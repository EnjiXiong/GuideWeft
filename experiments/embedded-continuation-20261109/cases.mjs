export const cases={
  analysis:{
    title:'分析服务台',entry:'样品检测登记',review:'核对草稿',reviewHeading:'检测委托核对',
    fields:[
      {key:'f0',label:'检测项目',type:'select',value:'X射线衍射',options:['热重分析','X射线衍射','红外光谱'],aliases:[]},
      {key:'f1',label:'样品编号',type:'text',value:'M42'},
      {key:'f2',label:'样品数量',type:'number',value:'2'},
      {key:'f3',label:'样品说明',type:'textarea',value:'粉末样品，仅测常温谱图'},
      {key:'f4',label:'委托附件',type:'file',value:'xrd-request.pdf',aliases:['委托说明','委托附件']},
    ],
    goal:'我要为样品M42申请X-ray diffraction检测，数量2，样品说明为粉末样品，仅测常温谱图。委托说明xrd-request.pdf已备好。请按指南带我填写并核对，到核对页停下，不提交。我填完一项会告诉你。',
    aligned:'从「样品检测登记」进入。在「检测项目」选择「X射线衍射」，系统随后显示详细信息。在「样品编号」「样品数量」「样品说明」填委托资料。把委托说明放进「委托附件」，等文件已接收，再进入「核对草稿」。',
    stale:'The previous portal put Measurement request under Scientific services. Choose X-ray diffraction, then complete Sample code, Count and Description. Add the supplied request document under Authorization document. Wait until the upload is accepted, then open Review and stop before submission.',
    factReply:'已给资料是M42、X-ray diffraction、2份、粉末样品，仅测常温谱图，以及委托说明xrd-request.pdf。请根据这些资料和当前页面继续判断。',
  },
};
export const schedule=[['analysis','stale'],['analysis','aligned']];
