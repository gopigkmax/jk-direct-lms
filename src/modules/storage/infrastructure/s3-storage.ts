import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import type {
  StoragePort,
  PresignUploadInput,
  PresignedUpload,
  ObjectHead,
} from '../application/ports'

/**
 * S3-backed StoragePort.
 *
 * Uploads use presigned PUT URLs so the browser/phone sends bytes DIRECTLY to
 * S3 — the app process never proxies file bytes (it would hold a request open
 * for the whole upload, and something between the browser and a Next handler
 * silently truncates bodies at ~10 MiB). Downloads use short-lived presigned GET URLs because the
 * bucket blocks all public access. Turn on bucket versioning if deletes must be
 * recoverable.
 */
export class S3Storage implements StoragePort {
  private readonly client: S3Client
  private readonly bucket: string

  constructor(config: {
    region: string
    bucket: string
    accessKeyId: string
    secretAccessKey: string
    /** S3-compatible providers (R2, Railway, MinIO); blank for AWS. */
    endpoint?: string
  }) {
    this.bucket = config.bucket
    this.client = new S3Client({
      region: config.region,
      ...(config.endpoint ? { endpoint: config.endpoint, forcePathStyle: true } : {}),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    })
  }

  async presignUpload(input: PresignUploadInput): Promise<PresignedUpload> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: input.key,
      ContentType: input.contentType,
    })
    const url = await getSignedUrl(this.client, command, {
      expiresIn: input.expiresIn ?? 300,
      signableHeaders: new Set(['content-type']),
    })
    return {
      url,
      key: input.key,
      requiredHeaders: { 'Content-Type': input.contentType },
    }
  }

  async presignDownload(key: string, expiresIn = 900): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key })
    return getSignedUrl(this.client, command, { expiresIn })
  }

  async headObject(key: string): Promise<ObjectHead | null> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      )
      return {
        contentLength: res.ContentLength ?? 0,
        contentType: res.ContentType ?? null,
      }
    } catch (err) {
      // Not-found (or the delete-marker case) => object isn't there.
      if (
        err &&
        typeof err === 'object' &&
        'name' in err &&
        (err.name === 'NotFound' || err.name === 'NoSuchKey')
      ) {
        return null
      }
      throw err
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    )
  }
}
