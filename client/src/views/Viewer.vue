<template>
  <div class="viewer-container">
    <div class="container">
      <div class="viewer-header">
        <button class="back-btn" @click="goBack">← 返回编辑</button>
        <div class="header-info">
          <div v-if="ensName" class="ens-badge">
            🌐 {{ ensName }}
            <span v-if="ensInfo?.source" class="ens-source">({{ ensInfo.source }})</span>
          </div>
          <div class="cid-info" v-if="cid">
            <span class="cid-label">CID:</span>
            <code class="cid-value">{{ cid }}</code>
            <button class="copy-btn" @click="copyCID" title="复制 CID">📋</button>
          </div>
        </div>
      </div>

      <div v-if="loading" class="loading-section">
        <div class="loading-spinner"></div>
        <p>正在从 IPFS 加载文章...</p>
      </div>

      <div v-else-if="error" class="error-section">
        <div class="error-banner">
          <span class="error-icon">❌</span>
          <span>{{ error }}</span>
        </div>
        <div class="error-actions">
          <p>可能的原因:</p>
          <ul>
            <li>IPFS 网络连接问题</li>
            <li>CID 不存在或已过期</li>
            <li>网关访问限制</li>
          </ul>
          <button class="btn btn-primary" @click="fetchArticle">重试</button>
        </div>
      </div>

      <div v-else-if="content" class="article-wrapper">
        <div class="article-meta">
          <div class="gateway-selector">
            <label>选择网关:</label>
            <select v-model="selectedGateway" @change="fetchArticle">
              <option v-for="gw in gateways" :key="gw.url" :value="gw.url">
                {{ gw.name }}
              </option>
            </select>
          </div>
          <div class="gateway-links">
            <a :href="`${selectedGateway}${cid}`" target="_blank" class="gateway-link">
              🌐 在网关中打开
            </a>
            <a :href="`ipfs://${cid}`" class="gateway-link">
              📦 IPFS 原生链接
            </a>
          </div>
        </div>
        <article class="markdown-article" v-html="renderedContent"></article>
      </div>

      <div v-if="!loading && !error && !content" class="empty-section">
        <p>请输入 CID 或 ENS 域名查看文章</p>
        <div class="cid-input">
          <input
            type="text"
            v-model="manualCid"
            placeholder="输入 IPFS CID 或 .eth 域名..."
            class="input-field"
          />
          <button class="btn btn-primary" @click="viewByCid">查看</button>
        </div>
        <p class="ens-hint">💡 支持 ENS 域名，例如: <code>vitalik.eth</code></p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { marked } from 'marked'
import axios from 'axios'
import { resolveENSName, isValidENSName } from '../utils/ens.js'

const route = useRoute()
const router = useRouter()

const cid = ref('')
const ensName = ref('')
const ensInfo = ref(null)
const manualCid = ref('')
const content = ref('')
const loading = ref(false)
const error = ref('')

const gateways = [
  { name: 'IPFS.io (官方)', url: 'https://ipfs.io/ipfs/' },
  { name: 'Cloudflare', url: 'https://cloudflare-ipfs.com/ipfs/' },
  { name: 'Pinata', url: 'https://gateway.pinata.cloud/ipfs/' },
  { name: 'Fleek', url: 'https://ipfs.fleek.co/ipfs/' },
  { name: 'DWeb.link', url: 'https://dweb.link/ipfs/' }
]

const selectedGateway = ref(gateways[0].url)

function convertIpfsLinks(markdownText, gatewayUrl) {
  if (!markdownText) return ''
  return markdownText.replace(/ipfs:\/\/([a-zA-Z0-9]+)/g, (match, cid) => {
    return `${gatewayUrl}${cid}`
  })
}

const renderedContent = computed(() => {
  const convertedContent = convertIpfsLinks(content.value || '', selectedGateway.value)
  return marked(convertedContent)
})

onMounted(async () => {
  const param = route.params.cid || ''
  if (param) {
    await resolveAndFetch(param)
  }
})

async function resolveAndFetch(input) {
  ensName.value = ''
  ensInfo.value = null
  cid.value = ''

  if (isValidENSName(input)) {
    ensName.value = input
    loading.value = true
    error.value = ''
    
    try {
      const result = await resolveENSName(input)
      ensInfo.value = result
      
      if (result.success && result.cid) {
        cid.value = result.cid
        await fetchArticle()
      } else {
        error.value = result.error || '该 ENS 域名未设置 IPFS 内容'
        loading.value = false
      }
    } catch (err) {
      console.error('ENS resolve error:', err)
      error.value = `解析 ENS 域名失败: ${err.message}`
      loading.value = false
    }
  } else {
    cid.value = input
    await fetchArticle()
  }
}

async function fetchArticle() {
  if (!cid.value) return

  loading.value = true
  error.value = ''
  content.value = ''

  try {
    const response = await axios.get(`${selectedGateway.value}${cid.value}`, {
      timeout: 30000,
      responseType: 'text'
    })
    content.value = response.data
  } catch (err) {
    console.error('Failed to fetch article:', err)
    error.value = `无法从 IPFS 获取文章: ${err.message}`
    
    if (selectedGateway.value !== gateways[0].url) {
      tryOtherGateways()
    }
  } finally {
    loading.value = false
  }
}

async function tryOtherGateways() {
  for (const gw of gateways) {
    if (gw.url === selectedGateway.value) continue
    
    try {
      console.log(`Trying gateway: ${gw.name}`)
      const response = await axios.get(`${gw.url}${cid.value}`, {
        timeout: 15000,
        responseType: 'text'
      })
      content.value = response.data
      selectedGateway.value = gw.url
      error.value = ''
      break
    } catch (err) {
      console.log(`Gateway ${gw.name} failed:`, err.message)
    }
  }
}

function viewByCid() {
  const input = manualCid.value.trim()
  if (input) {
    router.push(`/view/${input}`)
    resolveAndFetch(input)
  }
}

function goBack() {
  router.push('/')
}

function copyCID() {
  navigator.clipboard.writeText(cid.value)
  alert('CID 已复制到剪贴板')
}
</script>

<style scoped>
.viewer-container {
  max-width: 900px;
  margin: 0 auto;
  padding: 0 20px;
}

.viewer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 2rem;
  padding: 1rem;
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  flex-wrap: wrap;
  gap: 1rem;
}

.back-btn {
  padding: 0.5rem 1rem;
  border: none;
  background: #e2e8f0;
  color: #4a5568;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.2s;
}

.back-btn:hover {
  background: #cbd5e0;
}

.cid-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.cid-label {
  font-weight: 600;
  color: #4a5568;
}

.cid-value {
  background: #f7fafc;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-family: monospace;
  font-size: 0.875rem;
  color: #667eea;
}

.copy-btn {
  border: none;
  background: none;
  cursor: pointer;
  font-size: 1.25rem;
  padding: 0.25rem;
}

.loading-section {
  text-align: center;
  padding: 4rem 2rem;
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.loading-spinner {
  width: 50px;
  height: 50px;
  border: 4px solid #e2e8f0;
  border-top-color: #667eea;
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 1rem;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.error-section {
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  overflow: hidden;
}

.error-banner {
  background: #fed7d7;
  color: #742a2a;
  padding: 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.error-actions {
  padding: 1.5rem;
}

.error-actions ul {
  margin: 1rem 0 1rem 1.5rem;
  color: #4a5568;
}

.error-actions li {
  margin-bottom: 0.5rem;
}

.article-wrapper {
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  overflow: hidden;
}

.article-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  background: #f7fafc;
  border-bottom: 1px solid #e2e8f0;
  flex-wrap: wrap;
  gap: 1rem;
}

.gateway-selector {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.gateway-selector label {
  font-weight: 600;
  color: #4a5568;
}

.gateway-selector select {
  padding: 0.5rem;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  background: white;
  cursor: pointer;
}

.gateway-links {
  display: flex;
  gap: 1rem;
}

.gateway-link {
  color: #667eea;
  text-decoration: none;
  font-size: 0.875rem;
}

.gateway-link:hover {
  text-decoration: underline;
}

.markdown-article {
  padding: 2rem 1.5rem;
  line-height: 1.8;
  color: #2d3748;
}

.markdown-article h1,
.markdown-article h2,
.markdown-article h3 {
  margin-top: 2rem;
  margin-bottom: 1rem;
  color: #1a202c;
  font-weight: 700;
}

.markdown-article h1 {
  font-size: 2rem;
  border-bottom: 2px solid #e2e8f0;
  padding-bottom: 0.5rem;
}

.markdown-article h2 {
  font-size: 1.5rem;
}

.markdown-article h1:first-child,
.markdown-article h2:first-child,
.markdown-article h3:first-child {
  margin-top: 0;
}

.markdown-article p {
  margin-bottom: 1.25rem;
}

.markdown-article code {
  background: #f7fafc;
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  font-size: 0.875em;
  font-family: 'Monaco', 'Menlo', monospace;
  color: #e53e3e;
}

.markdown-article pre {
  background: #1a202c;
  color: #e2e8f0;
  padding: 1.25rem;
  border-radius: 8px;
  overflow-x: auto;
  margin-bottom: 1.5rem;
}

.markdown-article pre code {
  background: none;
  padding: 0;
  color: inherit;
  font-size: 0.875rem;
}

.markdown-article img {
  max-width: 100%;
  border-radius: 8px;
  margin: 1.5rem 0;
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}

.markdown-article ul,
.markdown-article ol {
  margin-left: 1.5rem;
  margin-bottom: 1.25rem;
}

.markdown-article li {
  margin-bottom: 0.5rem;
}

.markdown-article blockquote {
  border-left: 4px solid #667eea;
  padding-left: 1rem;
  margin: 1.5rem 0;
  color: #718096;
  font-style: italic;
  background: #f8f9ff;
  padding: 1rem 1.5rem;
  border-radius: 0 8px 8px 0;
}

.markdown-article a {
  color: #667eea;
  text-decoration: none;
}

.markdown-article a:hover {
  text-decoration: underline;
}

.markdown-article table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 1.5rem;
}

.markdown-article th,
.markdown-article td {
  border: 1px solid #e2e8f0;
  padding: 0.75rem 1rem;
  text-align: left;
}

.markdown-article th {
  background: #f7fafc;
  font-weight: 600;
}

.markdown-article hr {
  border: none;
  border-top: 1px solid #e2e8f0;
  margin: 2rem 0;
}

.empty-section {
  text-align: center;
  padding: 4rem 2rem;
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.empty-section p {
  color: #718096;
  margin-bottom: 1.5rem;
}

.cid-input {
  display: flex;
  gap: 0.5rem;
  max-width: 500px;
  margin: 0 auto;
}

.input-field {
  flex: 1;
  padding: 0.75rem 1rem;
  border: 2px solid #e0e0e0;
  border-radius: 8px;
  font-size: 1rem;
}

.input-field:focus {
  outline: none;
  border-color: #667eea;
}

.btn {
  padding: 0.75rem 1.5rem;
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.btn-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

.header-info {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.5rem;
}

.ens-badge {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  padding: 0.375rem 0.75rem;
  border-radius: 20px;
  font-size: 0.875rem;
  font-weight: 600;
}

.ens-source {
  font-size: 0.75rem;
  opacity: 0.8;
  font-weight: 400;
}

.ens-hint {
  margin-top: 1rem;
  color: #718096;
  font-size: 0.875rem;
}

.ens-hint code {
  background: #f7fafc;
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  font-size: 0.8em;
  color: #667eea;
}
</style>
