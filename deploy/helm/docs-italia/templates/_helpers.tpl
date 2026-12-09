{{- define "di.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "di.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{- define "di.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
app.kubernetes.io/name: {{ include "di.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Values.image.tag | default .Chart.AppVersion | trunc 63 | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/* Label di selezione di un componente: include "di.selectorLabels" (dict "ctx" . "component" "server") */}}
{{- define "di.selectorLabels" -}}
app.kubernetes.io/name: {{ include "di.name" .ctx }}
app.kubernetes.io/instance: {{ .ctx.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{- define "di.componentName" -}}
{{- printf "%s-%s" (include "di.fullname" .ctx) .component | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "di.image" -}}
{{- printf "%s:%s" .Values.image.repository (required "image.tag è obbligatorio (sha-<commit> o X.Y.Z)" .Values.image.tag) }}
{{- end }}

{{- define "di.host" -}}
{{- required "ingress.host è obbligatorio" .Values.ingress.host }}
{{- end }}

{{- define "di.publicUrl" -}}
{{- if .Values.publicUrl }}{{ trimSuffix "/" .Values.publicUrl }}{{ else }}{{ printf "https://%s" (include "di.host" .) }}{{ end }}
{{- end }}

{{- define "di.secretName" -}}
{{- if and .Values.secrets.secretProviderClass (not .Values.secrets.existingSecret) }}
{{- fail "secrets.secretProviderClass richiede secrets.existingSecret: il nome del Secret che sincronizza" }}
{{- end }}
{{- if .Values.secrets.existingSecret }}{{ .Values.secrets.existingSecret }}{{ else }}{{ include "di.fullname" . }}{{ end }}
{{- end }}

{{- define "di.storageService" -}}
{{- include "di.componentName" (dict "ctx" . "component" "storage") }}
{{- end }}

{{/* Contenuto del Secret del chart, usato anche per il checksum dei pod. */}}
{{- define "di.secretData" -}}
DATABASE_URL: {{ required "secrets.databaseUrl è obbligatorio" .Values.secrets.databaseUrl | quote }}
ADMIN_TOKEN: {{ required "secrets.adminToken è obbligatorio" .Values.secrets.adminToken | quote }}
{{- if .Values.storage.enabled }}
S3_SECRET_ACCESS_KEY: {{ required "storage.secretKey è obbligatoria con storage.enabled" .Values.storage.secretKey | quote }}
{{- end }}
{{- with .Values.secrets.smtpUrl }}
SMTP_URL: {{ . | quote }}
{{- end }}
{{- with .Values.secrets.githubToken }}
GITHUB_TOKEN: {{ . | quote }}
{{- end }}
{{- with .Values.secrets.githubAppId }}
GITHUB_APP_ID: {{ . | quote }}
{{- end }}
{{- with .Values.secrets.githubAppPrivateKey }}
GITHUB_APP_PRIVATE_KEY: {{ . | quote }}
{{- end }}
{{- with .Values.secrets.githubWebhookSecret }}
GITHUB_WEBHOOK_SECRET: {{ . | quote }}
{{- end }}
{{- range $k, $v := .Values.secrets.extra }}
{{ $k }}: {{ $v | quote }}
{{- end }}
{{- end }}

{{/* Checksum che riavvia i pod quando cambiano i segreti. Di un Secret
esistente Helm non vede i valori: conta solo il nome. */}}
{{- define "di.secretChecksum" -}}
{{- if .Values.secrets.existingSecret }}{{ .Values.secrets.existingSecret | sha256sum }}{{ else }}{{ include "di.secretData" . | sha256sum }}{{ end }}
{{- end }}

{{/* Variabili non sensibili di server, worker e Job di migrate. */}}
{{- define "di.serverEnv" -}}
- name: HOST
  value: 0.0.0.0
- name: PORT
  value: {{ .Values.server.port | quote }}
- name: PUBLIC_URL
  value: {{ include "di.publicUrl" . | quote }}
- name: SITE_URL
  value: {{ include "di.publicUrl" . | quote }}
{{- with .Values.config.organizations }}
- name: ORGANIZATIONS
  value: {{ . | quote }}
{{- end }}
{{- with .Values.config.dashboardAdminEmails }}
- name: DASHBOARD_ADMIN_EMAILS
  value: {{ . | quote }}
{{- end }}
{{- with .Values.config.smtpFrom }}
- name: SMTP_FROM
  value: {{ . | quote }}
{{- end }}
{{- with .Values.config.trustProxy }}
- name: TRUST_PROXY
  value: {{ . | quote }}
{{- end }}
- name: BUILD_PDF
  value: {{ .Values.config.buildPdf | quote }}
{{- if .Values.storage.enabled }}
- name: S3_BUCKET
  value: {{ .Values.storage.bucket | quote }}
- name: S3_ENDPOINT
  value: {{ printf "http://%s:8333" (include "di.storageService" .) | quote }}
- name: S3_REGION
  value: us-east-1
- name: S3_ACCESS_KEY_ID
  value: {{ .Values.storage.accessKey | quote }}
{{- end }}
# Bun, Python, Chromium e Java scrivono cache e profili nella home: con il
# filesystem di sola lettura vanno in /tmp (emptyDir).
- name: HOME
  value: /tmp
- name: XDG_CACHE_HOME
  value: /tmp/.cache
- name: XDG_CONFIG_HOME
  value: /tmp/.config
- name: BUN_RUNTIME_TRANSPILER_CACHE_PATH
  value: "0"
- name: PYTHONDONTWRITEBYTECODE
  value: "1"
{{- range $k, $v := .Values.config.env }}
- name: {{ $k }}
  value: {{ $v | quote }}
{{- end }}
{{- end }}

{{- define "di.podSecurityContext" -}}
{{- toYaml .Values.podSecurityContext }}
{{- end }}

{{- define "di.securityContext" -}}
{{- toYaml .Values.securityContext }}
{{- end }}

{{- define "di.scheduling" -}}
{{- with .Values.nodeSelector }}
nodeSelector:
  {{- toYaml . | nindent 2 }}
{{- end }}
{{- with .Values.tolerations }}
tolerations:
  {{- toYaml . | nindent 2 }}
{{- end }}
{{- with .Values.affinity }}
affinity:
  {{- toYaml . | nindent 2 }}
{{- end }}
{{- with .Values.imagePullSecrets }}
imagePullSecrets:
  {{- toYaml . | nindent 2 }}
{{- end }}
{{- end }}

{{/* Volume del driver Secrets Store CSI: ogni pod che legge il Secret lo
monta, così il driver crea il Secret sincronizzato prima che il pod parta e lo
tiene finché gira. */}}
{{- define "di.secretsStoreVolume" -}}
{{- with .Values.secrets.secretProviderClass }}
- name: secrets-store
  csi:
    driver: secrets-store.csi.k8s.io
    readOnly: true
    volumeAttributes:
      secretProviderClass: {{ . }}
{{- end }}
{{- end }}

{{- define "di.secretsStoreMount" -}}
{{- if .Values.secrets.secretProviderClass }}
- name: secrets-store
  mountPath: /mnt/secrets-store
  readOnly: true
{{- end }}
{{- end }}

{{/* Frammenti delle NetworkPolicy (vedi networkpolicy.yaml). */}}
{{- define "di.np.dns" -}}
- to:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: kube-system
      podSelector:
        matchLabels:
          k8s-app: kube-dns
  ports:
    - protocol: UDP
      port: 53
    - protocol: TCP
      port: 53
{{- end }}

{{- define "di.np.internet" -}}
{{- $except := concat (list "10.0.0.0/8" "100.64.0.0/10" "169.254.0.0/16" "172.16.0.0/12" "192.168.0.0/16") (.Values.networkPolicy.internetExcept | default list) }}
- ipBlock:
    cidr: 0.0.0.0/0
    except: {{ toJson $except }}
- ipBlock:
    cidr: ::/0
    except: ["fc00::/7", "fe80::/10"]
{{- end }}

{{- define "di.np.postgres" -}}
{{- if .Values.networkPolicy.postgres.cidrs }}
- to:
    {{- range .Values.networkPolicy.postgres.cidrs }}
    - ipBlock:
        cidr: {{ . }}
    {{- end }}
  ports:
    - protocol: TCP
      port: {{ .Values.networkPolicy.postgres.port }}
{{- end }}
{{- end }}

{{- define "di.np.storage" -}}
{{- if .Values.storage.enabled }}
- to:
    - podSelector:
        matchLabels:
          {{- include "di.selectorLabels" (dict "ctx" . "component" "storage") | nindent 10 }}
  ports:
    - protocol: TCP
      port: 8333
{{- end }}
{{- end }}
