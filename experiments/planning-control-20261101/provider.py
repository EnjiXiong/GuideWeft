"""Official image-input API adapter. Only the DeepSeek-planner arm calls this."""
import http.client,json,re,ssl,time
class DeepSeek:
    def __init__(self,credentials):
        keys=set(re.findall(r'sk-[A-Za-z0-9_-]{20,}',credentials.read_text()))
        if len(keys)!=1:raise RuntimeError('CREDENTIAL_CONFIGURATION')
        self.key=next(iter(keys));self.connection=None;self.calls=0
    def predict(self,prompt,image):
        self.calls+=1
        if self.connection is None:self.connection=http.client.HTTPSConnection('api.deepseek.com',timeout=60,context=ssl.create_default_context())
        body=json.dumps({'model':'deepseek-flash','temperature':0,'thinking':{'type':'disabled'},'max_tokens':192,'stream':False,
            'messages':[{'role':'user','content':[{'type':'text','text':prompt},{'type':'image_url','image_url':{'url':'data:image/png;base64,'+image,'detail':'original'}}]}]})
        start=time.perf_counter()
        try:
            self.connection.request('POST','/chat/completions',body.encode(),{'Authorization':'Bearer '+self.key,'Content-Type':'application/json'})
            response=self.connection.getresponse();payload=response.read()
            if response.status!=200:raise RuntimeError('HTTP_'+str(response.status))
            data=json.loads(payload)
            return {'text':data['choices'][0]['message']['content'],'model':data.get('model'),'usage':data.get('usage',{}),'inferenceMs':(time.perf_counter()-start)*1000}
        except Exception as e:
            self.connection.close();self.connection=None
            if isinstance(e,RuntimeError) and re.fullmatch(r'HTTP_\d+',str(e)):raise
            raise RuntimeError('API_TRANSPORT') from None
    def close(self):
        if self.connection:self.connection.close()
