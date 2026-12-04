# Azure setup — file uploads and AI

The app can keep uploaded files (PDFs, images) in **Azure Blob Storage** and run
its AI (reading files, handwriting OCR, quizzes, notes) on **Azure OpenAI**. The
code is already in the app and stays **off until the variables below are set** on
Railway. Nothing here uses account keys: the app signs in with Microsoft Entra ID
(`DefaultAzureCredential`, `src/lib/azure.ts`).

Which service is used is decided at boot:

| Setting present | Files go to | AI runs on |
|---|---|---|
| `AZURE_STORAGE_ACCOUNT` | Azure Blob | — |
| `AZURE_OPENAI_ENDPOINT` + `AZURE_OPENAI_DEPLOYMENT` | — | Azure OpenAI |
| only `S3_*` / `OPENAI_API_KEY` | S3 bucket | OpenAI |
| nothing (production) | off (503) | off (503) |

Azure wins when both are set. The logic is in `src/modules/storage/domain/provider.ts`
and `src/modules/ai/domain/provider.ts`.

## Rules for the shared subscription

- Create **your own resource group** only. Never touch `metabuilder-ai`,
  `app-storage`, `app-databases`, `app-hosting` or `mb-sandbox`; they run production.
- Region **southeastasia**.
- Entra ID sign-in only: `--auth-mode login` in the CLI, no account keys.
- VMs, AKS, Container Instances and AI Search are blocked by policy. This setup uses
  only Storage and Azure OpenAI.

## 0. Sign in

```powershell
az login --tenant 10b7b85e-f1b6-4708-9618-9f15a7c3fa3f
az account set --subscription e2c4a4d7-41db-488e-b021-a01608242c30
```

The names below are examples; change them if they're taken (storage account names
are global: 3–24 lowercase letters and digits).

```powershell
$rg = "jk-direct-lms"
$loc = "southeastasia"
$sa = "jkdirectfiles"
$ai = "jk-direct-ai"
$app = "https://jk-direct.up.railway.app"
```

## 1. Resource group

```powershell
az group create --name $rg --location $loc
```

## 2. Storage account and private container

Shared-key access is switched off, so the only way in is Entra ID.

```powershell
az storage account create --name $sa --resource-group $rg --location $loc --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 --allow-blob-public-access false --allow-shared-key-access false
az storage container-rm create --storage-account $sa --resource-group $rg --name uploads --public-access off
```

**Soft delete.** The app expects a deleted file to stay recoverable for a while,
as S3 bucket versioning gives. Keep deleted blobs for 30 days:

```powershell
az storage account blob-service-properties update --account-name $sa --resource-group $rg --enable-delete-retention true --delete-retention-days 30 --enable-container-delete-retention true --container-delete-retention-days 30
```

**CORS.** The browser uploads straight to Blob Storage, so the storage account
must accept the app's origin:

```powershell
az storage account blob-service-properties cors-rule add --account-name $sa --resource-group $rg --allowed-origins $app http://localhost:3000 --allowed-methods PUT GET HEAD OPTIONS --allowed-headers "*" --exposed-headers "*" --max-age 3600
```

If the app's domain changes later, update this rule, or uploads fail with a CORS error.

## 3. Azure OpenAI

```powershell
az cognitiveservices account create --name $ai --resource-group $rg --location $loc --kind OpenAI --sku S0 --custom-domain $ai
az cognitiveservices account update --name $ai --resource-group $rg --set properties.disableLocalAuth=true
```

`--custom-domain` is required for Entra ID sign-in. `disableLocalAuth` turns API
keys off.

**Deploy a model.** First see what this resource offers:

```powershell
az cognitiveservices account list-models --name $ai --resource-group $rg -o table
```

Pick a current GPT model that supports the **Responses API**, **PDF and image
input** and **structured outputs**. Then deploy it, filling in the name and
version from that list:

```powershell
az cognitiveservices account deployment create --name $ai --resource-group $rg --deployment-name <deployment-name> --model-format OpenAI --model-name <model-name> --model-version <model-version> --sku-name GlobalStandard --sku-capacity 50
```

`GlobalStandard` has the widest model choice but may process requests outside
Southeast Asia. Use `--sku-name Standard` if data must stay in the region and the
model offers it there. The deployment name you choose becomes `AZURE_OPENAI_DEPLOYMENT`.

## 4. The app's identity (app registration)

Railway runs outside Azure, so the app needs an Entra **app registration** with a
client secret.

```powershell
az ad app create --display-name jk-direct-lms-app
```

Note the `appId` it prints. Then create its service principal and a secret:

```powershell
az ad sp create --id <appId>
az ad app credential reset --id <appId> --display-name railway --years 1
```

The second command prints `appId`, `password` and `tenant`. **The password is
shown once.** Put it straight into Railway (step 6). Don't paste it into a file or
chat.

The secret expires after a year. Put a reminder in the calendar to rotate it: run
`credential reset` again and update Railway.

If the tenant doesn't let guests create app registrations, the Azure owner must
run this step.

## 5. Grant the roles

**This step needs Owner, User Access Administrator or Role Based Access Control
Administrator** on the resource group. A Contributor can't assign roles, so ask the
Azure owner to run it.

```powershell
$sp = az ad sp show --id <appId> --query id -o tsv
$saId = az storage account show --name $sa --resource-group $rg --query id -o tsv
$aiId = az cognitiveservices account show --name $ai --resource-group $rg --query id -o tsv
az role assignment create --assignee-object-id $sp --assignee-principal-type ServicePrincipal --role "Storage Blob Data Contributor" --scope $saId
az role assignment create --assignee-object-id $sp --assignee-principal-type ServicePrincipal --role "Cognitive Services OpenAI User" --scope $aiId
```

- **Storage Blob Data Contributor** lets the app read, write and delete files, and
  issue its signed upload/download links (user delegation SAS).
- **Cognitive Services OpenAI User** lets it call the model.

To run the app **locally** against Azure, give your own account the same two
roles. Leave the three `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` and
`AZURE_CLIENT_SECRET` blank, and `az login`.

Role changes can take a few minutes to apply.

## 6. Railway variables

Set these on the `web` service, then redeploy:

| Variable | Value |
|---|---|
| `AZURE_TENANT_ID` | `tenant` from step 4 |
| `AZURE_CLIENT_ID` | `appId` from step 4 |
| `AZURE_CLIENT_SECRET` | `password` from step 4 |
| `AZURE_STORAGE_ACCOUNT` | `$sa` (the account name, not a URL) |
| `AZURE_STORAGE_CONTAINER` | `uploads` (the default; can be left unset) |
| `AZURE_OPENAI_ENDPOINT` | `https://<$ai>.openai.azure.com/` |
| `AZURE_OPENAI_DEPLOYMENT` | the deployment name from step 3 |

You can set files and AI separately: storage only, AI only, or both.

## 7. Check it works

1. Upload a PDF or image anywhere in the app.
   - If it fails in the browser with a CORS error, check step 2's rule.
   - A 403 from `blob.core.windows.net` means the role in step 5 is missing or
     hasn't applied yet.
2. Open the uploaded file. It should load through a short-lived link.
3. Generate notes or a quiz from it.
   - A 401 or 403 means the OpenAI role is missing.
   - A 404 means the deployment name or endpoint is wrong.
4. The AI usage page (`ai_usage`) should show the deployment name as the model.

## Moving files that are already uploaded

Files uploaded before the switch stay where they were (S3 or the local disk). The
app only reads from the active store, so copy them across with `azcopy` (or
re-upload them) **before** switching on a live app that already holds files.
