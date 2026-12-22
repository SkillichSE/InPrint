import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const client = () => new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
});
const Bucket = () => process.env.R2_BUCKET!;

export const presignPut = (Key: string, ContentType: string, ContentLength: number) =>
  getSignedUrl(client(), new PutObjectCommand({ Bucket: Bucket(), Key, ContentType, ContentLength }), { expiresIn: 300 });

export const presignGet = (Key: string) =>
  getSignedUrl(client(), new GetObjectCommand({ Bucket: Bucket(), Key }), { expiresIn: 300 });

export const photoUrl = (key: string | null | undefined) =>
  key && process.env.NEXT_PUBLIC_R2_PUBLIC_URL ? `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/${key}` : null;

/** Размер загруженного объекта или null, если загрузки не было. */
export const objectSize = (Key: string) =>
  client().send(new HeadObjectCommand({ Bucket: Bucket(), Key })).then((r) => r.ContentLength ?? null, () => null);

export const readObject = async (Key: string) =>
  (await (await client().send(new GetObjectCommand({ Bucket: Bucket(), Key }))).Body!.transformToByteArray()).slice().buffer as ArrayBuffer;

export const deleteObject = (Key: string) => client().send(new DeleteObjectCommand({ Bucket: Bucket(), Key }));
