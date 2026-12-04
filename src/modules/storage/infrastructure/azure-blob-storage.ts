import {
  BlobSASPermissions,
  BlobServiceClient,
  RestError,
  SASProtocol,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
  type ContainerClient,
  type UserDelegationKey,
} from '@azure/storage-blob'
import type { TokenCredential } from '@azure/identity'
import type { ObjectHead, PresignUploadInput, PresignedUpload, StoragePort } from '../application/ports'
import { keyStillUsable, linkWindow } from '../domain/provider'

/** How long one signing key is fetched for. Azure allows up to 7 days; a few hours keeps it short-lived. */
const KEY_LIFETIME_SECONDS = 6 * 60 * 60

/**
 * Azure Blob Storage StoragePort. Signs in one of two ways:
 *   - the account key, from AZURE_STORAGE_CONNECTION_STRING when it is set (as
 *     Hosteloop and Fynday do): the links are plain service SAS signed with it.
 *   - otherwise Microsoft Entra ID, with no account key in the app — as below.
 *
 * Like the S3 store, the browser talks to the bucket DIRECTLY: the app hands out
 * short-lived links (SAS URLs) and never proxies file bytes. The links are
 * USER DELEGATION SAS: signed with a key Azure issues to the app's Entra identity
 * (`getUserDelegationKey`), so no storage account key exists in the app. The
 * identity needs "Storage Blob Data Contributor" on the account (it includes
 * the right to ask for that key). The container stays PRIVATE.
 *
 * With Entra ID, the signing key is cached and re-fetched before it would expire under a link.
 * Like S3's presigned PUT, a link cannot cap size: callers check the declared
 * size before signing and the real size (headObject) after the upload.
 */
export class AzureBlobStorage implements StoragePort {
  private readonly service: BlobServiceClient
  private readonly container: ContainerClient
  private key: { value: UserDelegationKey; expiresOn: Date } | null = null
  private keyLoading: Promise<UserDelegationKey> | null = null
  private readonly sharedKey: StorageSharedKeyCredential | null = null

  constructor(
    private readonly config: {
      /** The storage account NAME, e.g. `jkdirectfiles`. */
      account: string
      container: string
      /** Entra ID sign-in, or the account's access key. */
      credential: TokenCredential | { accountKey: string }
    },
  ) {
    const url = `https://${config.account}.blob.core.windows.net`
    if ('accountKey' in config.credential) {
      this.sharedKey = new StorageSharedKeyCredential(config.account, config.credential.accountKey)
      this.service = new BlobServiceClient(url, this.sharedKey)
    } else {
      this.service = new BlobServiceClient(url, config.credential)
    }
    this.container = this.service.getContainerClient(config.container)
  }

  /** A signing key that will outlive a link of `linkSeconds`; fetched once and shared by concurrent callers. */
  private async signingKey(linkSeconds: number): Promise<UserDelegationKey> {
    const now = new Date()
    if (this.key && keyStillUsable(this.key.expiresOn, now, linkSeconds)) return this.key.value
    if (!this.keyLoading) {
      const { startsOn, expiresOn } = linkWindow(now, KEY_LIFETIME_SECONDS)
      this.keyLoading = this.service
        .getUserDelegationKey(startsOn, expiresOn)
        .then((value) => {
          this.key = { value, expiresOn }
          return value
        })
        .finally(() => {
          this.keyLoading = null
        })
    }
    return this.keyLoading
  }

  /** A short-lived HTTPS link to one blob with the given permissions (`r` read, `cw` create + write). */
  private async link(key: string, permissions: string, expiresIn: number): Promise<string> {
    const { startsOn, expiresOn } = linkWindow(new Date(), expiresIn)
    const values = {
      containerName: this.config.container,
      blobName: key,
      permissions: BlobSASPermissions.parse(permissions),
      startsOn,
      expiresOn,
      protocol: SASProtocol.Https,
    }
    const sas = (
      this.sharedKey
        ? generateBlobSASQueryParameters(values, this.sharedKey)
        : generateBlobSASQueryParameters(values, await this.signingKey(expiresIn), this.config.account)
    ).toString()
    return `${this.container.getBlockBlobClient(key).url}?${sas}`
  }

  async presignUpload(input: PresignUploadInput): Promise<PresignedUpload> {
    return {
      url: await this.link(input.key, 'cw', input.expiresIn ?? 300),
      key: input.key,
      // A browser PUT to Blob Storage must say which kind of blob it creates; the
      // Content-Type it sends is stored as the blob's type.
      requiredHeaders: { 'Content-Type': input.contentType, 'x-ms-blob-type': 'BlockBlob' },
    }
  }

  async presignDownload(key: string, expiresIn = 900): Promise<string> {
    return this.link(key, 'r', expiresIn)
  }

  async headObject(key: string): Promise<ObjectHead | null> {
    try {
      const p = await this.container.getBlobClient(key).getProperties()
      return { contentLength: p.contentLength ?? 0, contentType: p.contentType ?? null }
    } catch (err) {
      if (err instanceof RestError && err.statusCode === 404) return null
      throw err
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.container.getBlobClient(key).deleteIfExists()
  }
}
