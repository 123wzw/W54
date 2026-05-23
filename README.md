# IPFS Markdown 文章发布系统

一个基于 Vue 3 和 Node.js 的全栈应用，用于将 Markdown 文章和图片上传到 IPFS 网络，并通过 CID 进行访问。

## 功能特性

- ✍️ Markdown 编辑器（支持编辑/预览/分屏模式）
- 🖼️ 图片上传（支持拖拽上传）
- 🚀 一键发布到 IPFS 网络
- 📄 通过 CID 查看已发布的文章
- 🌐 支持多个 IPFS 网关切换
- 🎨 美观的用户界面

## 技术栈

### 前端
- Vue 3 (Composition API)
- Vue Router
- Vite
- Axios
- Marked (Markdown 解析)

### 后端
- Node.js
- Express
- ipfs-http-client
- Multer (文件上传)
- CORS

## 项目结构

```
W54/
├── client/                 # 前端项目
│   ├── src/
│   │   ├── views/
│   │   │   ├── Editor.vue  # Markdown 编辑器页面
│   │   │   └── Viewer.vue  # 文章查看页面
│   │   ├── router/
│   │   │   └── index.js    # 路由配置
│   │   ├── App.vue         # 根组件
│   │   └── main.js         # 入口文件
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── server/                 # 后端项目
│   ├── index.js            # 服务器主文件
│   └── package.json
└── README.md               # 项目说明
```

## 快速开始

### 前置条件

- Node.js >= 14.x
- IPFS 节点（本地或使用公共网关）

#### 安装 IPFS（可选，推荐使用本地节点）

1. 下载并安装 IPFS: https://docs.ipfs.tech/install/
2. 启动 IPFS 守护进程:
   ```bash
   ipfs daemon
   ```

### 安装和运行

#### 1. 启动后端服务

```bash
cd server
npm install
npm start
```

后端服务将在 http://localhost:3000 启动

#### 2. 启动前端服务

```bash
cd client
npm install
npm run dev
```

前端服务将在 http://localhost:5173 启动

## 使用说明

### 发布文章

1. 打开 http://localhost:5173
2. 输入文章标题
3. （可选）上传图片，支持点击选择或拖拽上传
4. 在编辑器中编写 Markdown 内容
   - 在 Markdown 中引用图片：`![图片描述](图片文件名)`
   - 上传后系统会自动将图片文件名替换为 IPFS 网关链接
5. 点击「发布到 IPFS」按钮
6. 上传成功后，复制 CID 或点击「查看文章」按钮

### 查看文章

1. 通过上传成功页面的「查看文章」按钮直接访问
2. 或直接访问 URL: `http://localhost:5173/view/{CID}`
3. 可以在查看页面切换不同的 IPFS 网关

## API 接口

### POST /api/upload

上传 Markdown 文章和图片

**请求体 (multipart/form-data):**
- `title`: 文章标题
- `markdown`: Markdown 内容
- `images`: 图片文件（可多个）

**响应:**
```json
{
  "success": true,
  "cid": "Qm...",
  "metadata": {
    "title": "文章标题",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "markdownCID": "Qm...",
    "images": [
      {
        "originalName": "image.jpg",
        "cid": "Qm...",
        "url": "ipfs://Qm..."
      }
    ]
  },
  "gatewayUrl": "https://ipfs.io/ipfs/Qm..."
}
```

### POST /api/upload/markdown

仅上传 Markdown 内容

**请求体 (application/json):**
```json
{
  "title": "文章标题",
  "markdown": "# Markdown 内容"
}
```

### POST /api/upload/image

仅上传图片

**请求体 (multipart/form-data):**
- `image`: 图片文件

### GET /api/health

健康检查

## 配置说明

### IPFS 节点配置

在 `server/index.js` 中可以修改 IPFS 节点配置：

```javascript
ipfs = create({
  host: 'localhost',    // IPFS 节点地址
  port: 5001,           // API 端口
  protocol: 'http'      // 协议
});
```

如果没有本地 IPFS 节点，系统会自动回退到使用 Infura 的公共节点。

## 注意事项

1. **IPFS 数据是永久的**：一旦上传到 IPFS，数据将永久保存在网络中，无法删除
2. **公开访问**：上传到 IPFS 的内容可以被任何人访问，请勿上传敏感信息
3. **数据可用性**：数据需要被网络中的节点 pin 住才能长期可用，建议使用 Pinata 等服务
4. **网关速度**：公共 IPFS 网关可能较慢，建议使用本地节点或专用网关

## 常见问题

### Q: 上传失败怎么办？

A: 请检查：
- 后端服务是否正常运行
- IPFS 节点是否正常运行
- 网络连接是否正常
- 尝试使用不同的 IPFS 网关

### Q: 文章加载很慢？

A: IPFS 网络速度可能不稳定，可以尝试：
- 使用本地 IPFS 节点
- 切换到更快的网关
- 使用 Pinata 等服务 pin 住内容

### Q: 可以上传大文件吗？

A: 当前配置支持最大 100MB 的文件上传，可以在 `server/index.js` 中修改 Multer 配置。

### Q: ENS 域名绑定需要什么条件？

A: 您需要：
- 拥有一个 .eth 域名
- 安装 MetaMask 钱包
- 钱包中有足够的 ETH 支付 Gas 费用
- 确保钱包网络设置为以太坊主网

### Q: ENS 记录设置后多久生效？

A: 通常需要等待区块链确认（约 1-5 分钟），但全网解析可能需要更长时间。

### Q: 可以修改已绑定的 ENS 记录吗？

A: 可以，您可以随时重新设置 ENS 记录，指向新的文章 CID。

### Q: ENS 解析支持哪些记录类型？

A: 系统支持以下解析方式（按优先级）：
1. contenthash 记录（推荐）
2. text record: `ipfs`
3. text record: `url`（如果包含 IPFS 链接）

## License

MIT
