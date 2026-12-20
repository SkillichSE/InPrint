import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const client = () => new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
});
const Bucket = () => process.env.R2_BUCKET!;

/** Временная ссылка на загрузку: браузер кладёт файл прямо в R2, минуя наш сервер. */
export const presignPut = (Key: string, ContentType: string) =>
  getSignedUrl(client(), new PutObjectCommand({ Bucket: Bucket(), Key, ContentType }), { expiresIn: 300 });

/** Временная ссылка на скачивание приватного файла (модели). */
export const presignGet = (Key: string) =>
  getSignedUrl(client(), new GetObjectCommand({ Bucket: Bucket(), Key }), { expiresIn: 300 });

/** Фото отдаются через публичный CDN-домен бакета. */
export const photoUrl = (key: string | null | undefined) =>
  key && process.env.NEXT_PUBLIC_R2_PUBLIC_URL ? `${process.env.NEXT_PUBLIC_R2_PUBLIC_URL}/${key}` : null;

export const deleteObject = (Key: string) => client().send(new DeleteObjectCommand({ Bucket: Bucket(), Key }));
