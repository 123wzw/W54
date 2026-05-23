const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { create } = require('ipfs-http-client');
const { ethers } = require('ethers');

const app = express();
const port = 3000;

const MAINNET_RPC = 'https://eth.llamarpc.com';
const provider = new ethers.JsonRpcProvider(MAINNET_RPC);

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const storage = multer.memoryStorage();
const upload = multer({ storage: storage, limits: { fileSize: 100 * 1024 * 1024 } });

let ipfs;

async function initIPFS() {
  try {
    ipfs = create({
      host: 'localhost',
      port: 5001,
      protocol: 'http'
    });
    const id = await ipfs.id();
    console.log('IPFS node connected:', id.id);
  } catch (error) {
    console.warn('Warning: Could not connect to local IPFS node. Please ensure IPFS daemon is running.');
    console.warn('Using public IPFS gateway for demonstration...');
    ipfs = create({
      host: 'ipfs.infura.io',
      port: 5001,
      protocol: 'https'
    });
  }
}

async function uploadToIPFS(content, filename) {
  try {
    const file = {
      path: filename,
      content: content
    };
    const result = await ipfs.add(file);
    return result.cid.toString();
  } catch (error) {
    console.error('IPFS upload error:', error);
    throw new Error('Failed to upload to IPFS');
  }
}

async function uploadDirectoryToIPFS(files) {
  try {
    const results = [];
    for (const file of files) {
      const result = await ipfs.add({
        path: file.path,
        content: file.content
      });
      results.push({
        path: file.path,
        cid: result.cid.toString()
      });
    }
    return results;
  } catch (error) {
    console.error('IPFS directory upload error:', error);
    throw new Error('Failed to upload directory to IPFS');
  }
}

app.post('/api/upload', upload.array('images', 20), async (req, res) => {
  try {
    const { markdown, title } = req.body;
    const images = req.files || [];

    if (!markdown) {
      return res.status(400).json({ error: 'Markdown content is required' });
    }

    const timestamp = Date.now();
    const articleFilename = `${title ? title.replace(/[^a-z0-9]/gi, '_') : 'article'}_${timestamp}.md`;

    const imageCIDs = [];
    let processedMarkdown = markdown;

    for (const image of images) {
      const imageCID = await uploadToIPFS(image.buffer, image.originalname);
      const gatewayUrl = `https://cloudflare-ipfs.com/ipfs/${imageCID}`;
      imageCIDs.push({
        originalName: image.originalname,
        cid: imageCID,
        url: gatewayUrl,
        ipfsUrl: `ipfs://${imageCID}`
      });
      processedMarkdown = processedMarkdown.replace(
        new RegExp(image.originalname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'),
        gatewayUrl
      );
    }

    const markdownCID = await uploadToIPFS(Buffer.from(processedMarkdown), articleFilename);

    const metadata = {
      title: title || 'Untitled',
      createdAt: new Date().toISOString(),
      markdownCID: markdownCID,
      images: imageCIDs
    };

    res.json({
      success: true,
      cid: markdownCID,
      metadata: metadata,
      gatewayUrl: `https://cloudflare-ipfs.com/ipfs/${markdownCID}`
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: error.message || 'Upload failed' });
  }
});

app.post('/api/upload/markdown', async (req, res) => {
  try {
    const { markdown, title } = req.body;

    if (!markdown) {
      return res.status(400).json({ error: 'Markdown content is required' });
    }

    const timestamp = Date.now();
    const filename = `${title ? title.replace(/[^a-z0-9]/gi, '_') : 'article'}_${timestamp}.md`;
    const cid = await uploadToIPFS(Buffer.from(markdown), filename);

    res.json({
      success: true,
      cid: cid,
      gatewayUrl: `https://cloudflare-ipfs.com/ipfs/${cid}`
    });
  } catch (error) {
    console.error('Markdown upload error:', error);
    res.status(500).json({ error: error.message || 'Upload failed' });
  }
});

app.post('/api/upload/image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image file provided' });
    }

    const cid = await uploadToIPFS(req.file.buffer, req.file.originalname);

    res.json({
      success: true,
      cid: cid,
      originalName: req.file.originalname,
      gatewayUrl: `https://cloudflare-ipfs.com/ipfs/${cid}`
    });
  } catch (error) {
    console.error('Image upload error:', error);
    res.status(500).json({ error: error.message || 'Upload failed' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

function decodeContenthash(contenthash) {
  if (!contenthash || contenthash === '0x') return null;
  
  if (contenthash.startsWith('0xe3010170')) {
    const cidHex = contenthash.slice(10);
    const cidBytes = ethers.getBytes('0x' + cidHex);
    return 'Qm' + ethers.encodeBase58(cidBytes);
  }
  
  if (contenthash.startsWith('0xe5010170')) {
    const cidBytes = ethers.getBytes(contenthash.slice(4));
    return 'b' + ethers.encodeBase36(cidBytes).toLowerCase();
  }
  
  return null;
}

app.get('/api/ens/resolve/:name', async (req, res) => {
  try {
    const { name } = req.params;
    
    if (!name.endsWith('.eth')) {
      return res.status(400).json({ error: 'Invalid ENS name. Must end with .eth' });
    }

    const resolver = await provider.getResolver(name);
    
    if (!resolver) {
      return res.status(404).json({ error: 'ENS name not found or no resolver set' });
    }

    let contenthash = null;
    let cid = null;
    let source = null;

    try {
      contenthash = await resolver.getContentHash();
      if (contenthash) {
        cid = decodeContenthash(contenthash);
        source = 'contenthash';
      }
    } catch (err) {
      console.warn('Failed to get contenthash:', err.message);
    }

    if (!cid) {
      try {
        const textRecord = await resolver.getText('ipfs');
        if (textRecord && textRecord.length > 0) {
          cid = textRecord.replace('ipfs://', '').replace('/ipfs/', '');
          source = 'text_record';
        }
      } catch (err) {
        console.warn('Failed to get text record:', err.message);
      }
    }

    if (!cid) {
      try {
        const urlRecord = await resolver.getText('url');
        if (urlRecord && urlRecord.includes('ipfs')) {
          const match = urlRecord.match(/ipfs[\/:]([a-zA-Z0-9]+)/);
          if (match) {
            cid = match[1];
            source = 'text_record_url';
          }
        }
      } catch (err) {
        console.warn('Failed to get url text record:', err.message);
      }
    }

    const address = await provider.resolveName(name);

    if (cid) {
      res.json({
        success: true,
        name: name,
        cid: cid,
        source: source,
        contenthash: contenthash,
        address: address,
        gatewayUrl: `https://cloudflare-ipfs.com/ipfs/${cid}`
      });
    } else {
      res.json({
        success: false,
        name: name,
        address: address,
        error: 'No IPFS content found for this ENS name'
      });
    }
  } catch (error) {
    console.error('ENS resolve error:', error);
    res.status(500).json({ error: error.message || 'Failed to resolve ENS name' });
  }
});

app.get('/api/ens/:name/avatar', async (req, res) => {
  try {
    const { name } = req.params;
    
    if (!name.endsWith('.eth')) {
      return res.status(400).json({ error: 'Invalid ENS name' });
    }

    const resolver = await provider.getResolver(name);
    
    if (!resolver) {
      return res.status(404).json({ error: 'ENS name not found' });
    }

    const avatar = await resolver.getAvatar();
    const nameText = await resolver.getText('name');
    const description = await resolver.getText('description');

    res.json({
      success: true,
      name: name,
      avatar: avatar?.url || null,
      displayName: nameText || null,
      description: description || null
    });
  } catch (error) {
    console.error('ENS avatar error:', error);
    res.status(500).json({ error: error.message || 'Failed to get ENS info' });
  }
});

app.post('/api/ens/encode-contenthash', async (req, res) => {
  try {
    const { cid } = req.body;
    
    if (!cid) {
      return res.status(400).json({ error: 'CID is required' });
    }

    let contenthash;
    
    if (cid.startsWith('Qm')) {
      const cidBytes = ethers.decodeBase58(cid);
      const prefix = new Uint8Array([0xe3, 0x01, 0x01, 0x70]);
      const fullBytes = new Uint8Array(prefix.length + cidBytes.length);
      fullBytes.set(prefix);
      fullBytes.set(cidBytes, prefix.length);
      contenthash = ethers.hexlify(fullBytes);
    } else if (cid.startsWith('b')) {
      const cidHex = ethers.decodeBase36(cid.slice(1));
      const cidBytes = ethers.getBytes(cidHex);
      const prefix = new Uint8Array([0xe5, 0x01, 0x01, 0x70]);
      const fullBytes = new Uint8Array(prefix.length + cidBytes.length);
      fullBytes.set(prefix);
      fullBytes.set(cidBytes, prefix.length);
      contenthash = ethers.hexlify(fullBytes);
    } else {
      return res.status(400).json({ error: 'Unsupported CID format' });
    }

    res.json({
      success: true,
      cid: cid,
      contenthash: contenthash
    });
  } catch (error) {
    console.error('Encode contenthash error:', error);
    res.status(500).json({ error: error.message || 'Failed to encode contenthash' });
  }
});

app.listen(port, async () => {
  console.log(`Server running on http://localhost:${port}`);
  await initIPFS();
});
