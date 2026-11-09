// Only the byte-stream transport is local. Framing and JSON-RPC validation use the SDK.
export class UnixMcpTransport {
  constructor(socket,{ReadBuffer,serializeMessage}) {
    this.socket=socket;this.buffer=new ReadBuffer();this.serialize=serializeMessage;this.started=false;
  }
  async start() {
    if(this.started)throw new Error('Transport already started');this.started=true;
    this.socket.on('data',chunk=>{
      try{this.buffer.append(chunk);let message;while((message=this.buffer.readMessage())!==null)this.onmessage?.(message);}
      catch(error){this.onerror?.(error);this.socket.destroy();}
    });
    this.socket.on('error',error=>this.onerror?.(error));
    this.socket.on('close',()=>{this.buffer.clear();this.onclose?.();});
    this.socket.resume();
  }
  async send(message) {
    if(this.socket.destroyed)throw new Error('SAGE_CHROME_BROKER_UNAVAILABLE');
    await new Promise((resolve,reject)=>this.socket.write(this.serialize(message),error=>error?reject(error):resolve()));
  }
  async close() {this.socket.destroy();this.buffer.clear();}
}
