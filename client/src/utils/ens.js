import { BrowserProvider, Contract, ethers } from 'ethers'
import axios from 'axios'

export async function resolveENSName(name) {
  try {
    const response = await axios.get(`/api/ens/resolve/${name}`)
    return response.data
  } catch (error) {
    console.error('ENS resolve error:', error)
    throw error
  }
}

export async function getENSInfo(name) {
  try {
    const response = await axios.get(`/api/ens/${name}/avatar`)
    return response.data
  } catch (error) {
    console.error('ENS info error:', error)
    throw error
  }
}

export async function encodeContenthash(cid) {
  try {
    const response = await axios.post('/api/ens/encode-contenthash', { cid })
    return response.data
  } catch (error) {
    console.error('Encode contenthash error:', error)
    throw error
  }
}

export async function connectWallet() {
  if (!window.ethereum) {
    throw new Error('MetaMask is not installed. Please install MetaMask to use this feature.')
  }

  const provider = new BrowserProvider(window.ethereum)
  await provider.send('eth_requestAccounts', [])
  const signer = await provider.getSigner()
  const address = await signer.getAddress()
  
  return { provider, signer, address }
}

export async function setENSContentHash(ensName, cid, signer) {
  try {
    const encodeResult = await encodeContenthash(cid)
    const contenthash = encodeResult.contenthash

    const publicResolverAddress = '0x4976fb03C32e5B8cfe2b6cCB31c09Ba78EBaBa41'
    
    const resolverAbi = [
      'function setContenthash(bytes32 node, bytes calldata hash) external'
    ]

    const namehash = getNameHash(ensName)
    
    const resolverContract = new ethers.Contract(
      publicResolverAddress,
      resolverAbi,
      signer
    )

    const tx = await resolverContract.setContenthash(namehash, contenthash)
    await tx.wait()

    return {
      success: true,
      transactionHash: tx.hash,
      contenthash: contenthash
    }
  } catch (error) {
    console.error('Set contenthash error:', error)
    throw error
  }
}

export async function setENSTextRecord(ensName, key, value, signer) {
  try {
    const publicResolverAddress = '0x4976fb03C32e5B8cfe2b6cCB31c09Ba78EBaBa41'
    
    const resolverAbi = [
      'function setText(bytes32 node, string calldata key, string calldata value) external'
    ]

    const namehash = getNameHash(ensName)
    
    const resolverContract = new ethers.Contract(
      publicResolverAddress,
      resolverAbi,
      signer
    )

    const tx = await resolverContract.setText(namehash, key, value)
    await tx.wait()

    return {
      success: true,
      transactionHash: tx.hash
    }
  } catch (error) {
    console.error('Set text record error:', error)
    throw error
  }
}

function getNameHash(name) {
  let hash = '0x' + '00'.repeat(32)
  
  if (name) {
    const labels = name.split('.').reverse()
    
    for (const label of labels) {
      const labelHash = ethers.keccak256(ethers.toUtf8Bytes(label))
      hash = ethers.keccak256('0x' + hash.slice(2) + labelHash.slice(2))
    }
  }
  
  return hash
}

export function isValidENSName(name) {
  return /^[a-zA-Z0-9-]+\.eth$/.test(name)
}
