<template>
  <div class="editor-container">
    <div class="container">
      <div class="header-section">
        <h2>✍️ 编写 Markdown 文章</h2>
        <p class="subtitle">将您的文章和图片上传到 IPFS 网络，永久保存</p>
      </div>

      <div class="form-group">
        <label for="title">文章标题</label>
        <input
          type="text"
          id="title"
          v-model="title"
          placeholder="请输入文章标题..."
          class="input-field"
        />
      </div>

      <div class="upload-section">
        <label>上传图片（可选）</label>
        <div class="image-upload-area" @click="triggerFileInput" @dragover.prevent @drop.prevent="handleDrop">
          <input
            type="file"
            ref="fileInput"
            multiple
            accept="image/*"
            style="display: none"
            @change="handleFileSelect"
          />
          <div class="upload-placeholder">
            <span class="upload-icon">🖼️</span>
            <p>点击或拖拽图片到此处上传</p>
            <p class="upload-hint">支持 JPG、PNG、GIF 等格式</p>
          </div>
        </div>

        <div v-if="uploadedImages.length > 0" class="image-list">
          <div v-for="(img, index) in uploadedImages" :key="index" class="image-item">
            <img :src="img.preview" :alt="img.name" class="preview-thumb" />
            <div class="image-info">
              <span class="image-name">{{ img.name }}</span>
              <span class="image-cid" v-if="img.cid">CID: {{ img.cid }}</span>
            </div>
            <button class="remove-btn" @click="removeImage(index)">×</button>
          </div>
        </div>
      </div>

      <div class="editor-wrapper">
        <div class="editor-tabs">
          <button
            :class="['tab-btn', { active: activeTab === 'edit' }]"
            @click="activeTab = 'edit'"
          >
            编辑
          </button>
          <button
            :class="['tab-btn', { active: activeTab === 'preview' }]"
            @click="activeTab = 'preview'"
          >
            预览
          </button>
          <button
            :class="['tab-btn', { active: activeTab === 'split' }]"
            @click="activeTab = 'split'"
          >
            分屏
          </button>
        </div>

        <div :class="['editor-content', activeTab]">
          <div v-show="activeTab !== 'preview'" class="editor-pane">
            <textarea
              v-model="markdown"
              placeholder="在此输入 Markdown 内容...

# 标题

普通文本内容

**加粗文本** *斜体文本*

- 列表项1
- 列表项2

![图片描述](图片文件名)

```
代码块
```
"
              class="markdown-editor"
            ></textarea>
          </div>
          <div v-show="activeTab !== 'edit'" class="preview-pane">
            <div class="markdown-preview" v-html="renderedMarkdown"></div>
          </div>
        </div>
      </div>

      <div class="actions">
        <button
          class="btn btn-primary"
          @click="uploadToIPFS"
          :disabled="uploading"
        >
          {{ uploading ? '上传中...' : '🚀 发布到 IPFS' }}
        </button>
        <button class="btn btn-secondary" @click="clearForm">清空</button>
      </div>

      <div v-if="uploadResult" class="result-section">
        <div class="success-banner">
          <span class="success-icon">✅</span>
          <span>上传成功！文章已发布到 IPFS 网络</span>
        </div>
        <div class="result-details">
          <div class="result-item">
            <label>CID:</label>
            <code>{{ uploadResult.cid }}</code>
          </div>
          <div class="result-item">
            <label>网关访问:</label>
            <a :href="uploadResult.gatewayUrl" target="_blank">{{ uploadResult.gatewayUrl }}</a>
          </div>
          <div class="result-actions">
            <button class="btn btn-primary" @click="viewArticle">查看文章</button>
            <button class="btn btn-secondary" @click="copyCID">复制 CID</button>
          </div>

          <div class="ens-section">
            <h3>🔗 绑定 ENS 域名</h3>
            <p class="ens-desc">将您的 .eth 域名指向这篇文章，实现去中心化链接</p>
            
            <div class="ens-form">
              <input
                type="text"
                v-model="ensName"
                placeholder="输入您的 .eth 域名"
                class="input-field"
                :disabled="ensLoading"
              />
              <button
                class="btn btn-primary"
                @click="bindENS"
                :disabled="!ensName || ensLoading || !isValidENS(ensName)"
              >
                {{ ensLoading ? '处理中...' : '绑定域名' }}
              </button>
            </div>

            <div v-if="ensError" class="ens-error">
              {{ ensError }}
            </div>

            <div v-if="ensSuccess" class="ens-success">
              ✅ ENS 域名绑定成功！您现在可以通过 <strong>{{ ensName }}</strong> 访问这篇文章
            </div>

            <div class="ens-info">
              <p class="ens-hint">💡 <strong>绑定方式：</strong></p>
              <ul>
                <li><strong>方式一（推荐）</strong>：通过 MetaMask 直接设置 contenthash</li>
                <li><strong>方式二</strong>：在 ENS App 手动设置 Text Record，key: <code>ipfs</code>, value: <code>{{ uploadResult?.cid }}</code></li>
              </ul>
              <button v-if="walletConnected" class="wallet-status">✅ 钱包已连接: {{ walletAddress }}</button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="errorMessage" class="error-section">
        <div class="error-banner">
          <span class="error-icon">❌</span>
          <span>{{ errorMessage }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { marked } from 'marked'
import axios from 'axios'
import { connectWallet, setENSTextRecord, isValidENSName } from '../utils/ens.js'

const router = useRouter()

const title = ref('')
const markdown = ref('')
const activeTab = ref('split')
const uploading = ref(false)
const uploadResult = ref(null)
const errorMessage = ref('')
const uploadedImages = ref([])
const fileInput = ref(null)

const ensName = ref('')
const ensLoading = ref(false)
const ensError = ref('')
const ensSuccess = ref(false)
const walletConnected = ref(false)
const walletAddress = ref('')
let signer = null

function convertIpfsLinks(markdownText) {
  if (!markdownText) return ''
  return markdownText.replace(/ipfs:\/\/([a-zA-Z0-9]+)/g, (match, cid) => {
    return `https://cloudflare-ipfs.com/ipfs/${cid}`
  })
}

function convertLocalImageLinks(markdownText, images) {
  if (!markdownText) return ''
  let result = markdownText
  images.forEach(img => {
    const regex = new RegExp(`!\\[([^\\]]*)\\]\\(${img.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`, 'g')
    result = result.replace(regex, `![$1](${img.preview})`)
  })
  return result
}

const renderedMarkdown = computed(() => {
  let content = markdown.value
  content = convertLocalImageLinks(content, uploadedImages.value)
  content = convertIpfsLinks(content)
  return marked(content)
})

function triggerFileInput() {
  fileInput.value.click()
}

function handleFileSelect(event) {
  const files = Array.from(event.target.files)
  addImages(files)
}

function handleDrop(event) {
  const files = Array.from(event.dataTransfer.files).filter(f => f.type.startsWith('image/'))
  addImages(files)
}

function addImages(files) {
  for (const file of files) {
    const reader = new FileReader()
    reader.onload = (e) => {
      uploadedImages.value.push({
        file: file,
        name: file.name,
        preview: e.target.result,
        cid: null
      })
    }
    reader.readAsDataURL(file)
  }
}

function removeImage(index) {
  uploadedImages.value.splice(index, 1)
}

async function uploadToIPFS() {
  if (!markdown.value.trim()) {
    errorMessage.value = '请输入 Markdown 内容'
    return
  }

  uploading.value = true
  errorMessage.value = ''
  uploadResult.value = null

  try {
    const formData = new FormData()
    formData.append('title', title.value || 'Untitled')
    formData.append('markdown', markdown.value)

    for (const img of uploadedImages.value) {
      formData.append('images', img.file)
    }

    const response = await axios.post('/api/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    })

    uploadResult.value = response.data

    if (response.data.metadata && response.data.metadata.images) {
      response.data.metadata.images.forEach((img, index) => {
        if (uploadedImages.value[index]) {
          uploadedImages.value[index].cid = img.cid
        }
      })
    }
  } catch (error) {
    console.error('Upload error:', error)
    errorMessage.value = error.response?.data?.error || '上传失败，请检查后端服务是否运行'
  } finally {
    uploading.value = false
  }
}

function viewArticle() {
  if (uploadResult.value) {
    router.push(`/view/${uploadResult.value.cid}`)
  }
}

function copyCID() {
  if (uploadResult.value) {
    navigator.clipboard.writeText(uploadResult.value.cid)
    alert('CID 已复制到剪贴板')
  }
}

function clearForm() {
  title.value = ''
  markdown.value = ''
  uploadedImages.value = []
  uploadResult.value = null
  errorMessage.value = ''
  ensName.value = ''
  ensError.value = ''
  ensSuccess.value = false
}

function isValidENS(name) {
  return isValidENSName(name)
}

async function bindENS() {
  if (!uploadResult.value?.cid) return
  
  ensLoading.value = true
  ensError.value = ''
  ensSuccess.value = false

  try {
    if (!walletConnected.value) {
      const wallet = await connectWallet()
      signer = wallet.signer
      walletAddress.value = wallet.address
      walletConnected.value = true
    }

    const result = await setENSTextRecord(
      ensName.value,
      'ipfs',
      uploadResult.value.cid,
      signer
    )

    ensSuccess.value = true
    console.log('ENS binding transaction:', result.transactionHash)
  } catch (error) {
    console.error('ENS binding error:', error)
    ensError.value = error.message || '绑定失败，请检查钱包连接和域名所有权'
  } finally {
    ensLoading.value = false
  }
}
</script>

<style scoped>
.editor-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 20px;
}

.header-section {
  text-align: center;
  margin-bottom: 2rem;
}

.header-section h2 {
  font-size: 2rem;
  color: #333;
  margin-bottom: 0.5rem;
}

.subtitle {
  color: #666;
}

.form-group {
  margin-bottom: 1.5rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 600;
  color: #333;
}

.input-field {
  width: 100%;
  padding: 0.75rem 1rem;
  border: 2px solid #e0e0e0;
  border-radius: 8px;
  font-size: 1rem;
  transition: border-color 0.3s;
}

.input-field:focus {
  outline: none;
  border-color: #667eea;
}

.upload-section {
  margin-bottom: 1.5rem;
}

.upload-section label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 600;
  color: #333;
}

.image-upload-area {
  border: 2px dashed #cbd5e0;
  border-radius: 8px;
  padding: 2rem;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s;
  background: white;
}

.image-upload-area:hover {
  border-color: #667eea;
  background: #f8f9ff;
}

.upload-placeholder .upload-icon {
  font-size: 3rem;
  display: block;
  margin-bottom: 0.5rem;
}

.upload-hint {
  color: #999;
  font-size: 0.875rem;
  margin-top: 0.25rem;
}

.image-list {
  margin-top: 1rem;
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}

.image-item {
  display: flex;
  align-items: center;
  background: white;
  padding: 0.5rem;
  border-radius: 8px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  position: relative;
}

.preview-thumb {
  width: 60px;
  height: 60px;
  object-fit: cover;
  border-radius: 4px;
  margin-right: 0.75rem;
}

.image-info {
  display: flex;
  flex-direction: column;
  max-width: 150px;
}

.image-name {
  font-size: 0.875rem;
  color: #333;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.image-cid {
  font-size: 0.75rem;
  color: #667eea;
  font-family: monospace;
}

.remove-btn {
  position: absolute;
  top: -8px;
  right: -8px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #e53e3e;
  color: white;
  border: none;
  cursor: pointer;
  font-size: 1rem;
  line-height: 1;
}

.editor-wrapper {
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  overflow: hidden;
  margin-bottom: 1.5rem;
}

.editor-tabs {
  display: flex;
  background: #f7fafc;
  border-bottom: 1px solid #e2e8f0;
}

.tab-btn {
  padding: 0.75rem 1.5rem;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 0.875rem;
  color: #718096;
  border-bottom: 2px solid transparent;
  transition: all 0.2s;
}

.tab-btn.active {
  color: #667eea;
  border-bottom-color: #667eea;
  background: white;
}

.editor-content {
  display: flex;
  min-height: 400px;
}

.editor-content.split {
  flex-direction: row;
}

.editor-content.edit .editor-pane,
.editor-content.preview .preview-pane {
  width: 100%;
}

.editor-pane,
.preview-pane {
  flex: 1;
  padding: 1rem;
}

.editor-pane {
  border-right: 1px solid #e2e8f0;
}

.markdown-editor {
  width: 100%;
  height: 100%;
  min-height: 400px;
  border: none;
  outline: none;
  resize: none;
  font-family: 'Monaco', 'Menlo', monospace;
  font-size: 0.875rem;
  line-height: 1.6;
}

.markdown-preview {
  line-height: 1.8;
  color: #2d3748;
}

.markdown-preview h1,
.markdown-preview h2,
.markdown-preview h3 {
  margin-top: 1.5rem;
  margin-bottom: 1rem;
  color: #1a202c;
}

.markdown-preview h1:first-child,
.markdown-preview h2:first-child,
.markdown-preview h3:first-child {
  margin-top: 0;
}

.markdown-preview p {
  margin-bottom: 1rem;
}

.markdown-preview code {
  background: #f7fafc;
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  font-size: 0.875em;
}

.markdown-preview pre {
  background: #1a202c;
  color: #e2e8f0;
  padding: 1rem;
  border-radius: 8px;
  overflow-x: auto;
  margin-bottom: 1rem;
}

.markdown-preview pre code {
  background: none;
  padding: 0;
  color: inherit;
}

.markdown-preview img {
  max-width: 100%;
  border-radius: 8px;
  margin: 1rem 0;
}

.markdown-preview ul,
.markdown-preview ol {
  margin-left: 1.5rem;
  margin-bottom: 1rem;
}

.markdown-preview blockquote {
  border-left: 4px solid #667eea;
  padding-left: 1rem;
  margin: 1rem 0;
  color: #718096;
  font-style: italic;
}

.actions {
  display: flex;
  gap: 1rem;
  justify-content: center;
  margin-bottom: 2rem;
}

.btn {
  padding: 0.75rem 2rem;
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-primary {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.btn-primary:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

.btn-secondary {
  background: #e2e8f0;
  color: #4a5568;
}

.btn-secondary:hover {
  background: #cbd5e0;
}

.result-section {
  background: white;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  overflow: hidden;
  margin-bottom: 2rem;
}

.success-banner {
  background: #c6f6d5;
  color: #22543d;
  padding: 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
}

.result-details {
  padding: 1.5rem;
}

.result-item {
  margin-bottom: 1rem;
  display: flex;
  align-items: flex-start;
  gap: 1rem;
}

.result-item label {
  font-weight: 600;
  color: #4a5568;
  min-width: 80px;
}

.result-item code {
  background: #f7fafc;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-family: monospace;
  word-break: break-all;
}

.result-item a {
  color: #667eea;
  text-decoration: none;
  word-break: break-all;
}

.result-item a:hover {
  text-decoration: underline;
}

.result-actions {
  display: flex;
  gap: 1rem;
  margin-top: 1rem;
}

.error-section {
  margin-bottom: 2rem;
}

.error-banner {
  background: #fed7d7;
  color: #742a2a;
  padding: 1rem;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.ens-section {
  margin-top: 2rem;
  padding-top: 2rem;
  border-top: 1px solid #e2e8f0;
}

.ens-section h3 {
  font-size: 1.25rem;
  color: #2d3748;
  margin-bottom: 0.5rem;
}

.ens-desc {
  color: #718096;
  margin-bottom: 1rem;
  font-size: 0.875rem;
}

.ens-form {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.ens-form .input-field {
  flex: 1;
}

.ens-error {
  background: #fed7d7;
  color: #742a2a;
  padding: 0.75rem 1rem;
  border-radius: 6px;
  margin-bottom: 1rem;
  font-size: 0.875rem;
}

.ens-success {
  background: #c6f6d5;
  color: #22543d;
  padding: 0.75rem 1rem;
  border-radius: 6px;
  margin-bottom: 1rem;
  font-size: 0.875rem;
}

.ens-info {
  background: #f7fafc;
  padding: 1rem;
  border-radius: 6px;
  margin-top: 1rem;
}

.ens-hint {
  font-weight: 600;
  color: #2d3748;
  margin-bottom: 0.5rem;
}

.ens-info ul {
  margin-left: 1.5rem;
  color: #4a5568;
  font-size: 0.875rem;
}

.ens-info li {
  margin-bottom: 0.5rem;
}

.ens-info code {
  background: #e2e8f0;
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  font-size: 0.8em;
}

.wallet-status {
  margin-top: 0.75rem;
  padding: 0.5rem 0.75rem;
  background: #c6f6d5;
  color: #22543d;
  border: none;
  border-radius: 4px;
  font-size: 0.875rem;
  cursor: default;
}
</style>
