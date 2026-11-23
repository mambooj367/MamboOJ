export async function readGzipJson(file,maxBytes,limitMessage){
  const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const chunks=[]
  let bytes=0
  try{
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      bytes+=value.byteLength
      if(bytes>maxBytes)throw new Error(limitMessage)
      chunks.push(value)
    }
  }finally{
    await reader.cancel()
  }
  return JSON.parse(await new Blob(chunks).text())
}
