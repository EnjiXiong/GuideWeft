export const cases = {
  visit: {
    title: 'Visitor services',
    menus: ['Records office', 'Reception desk'],
    correctMenu: 1, entry: 'Visitor access request', distractor: 'Request archive copy',
    heading: 'Visit details', review: 'Check request', reviewHeading: 'Request review',
    fields: [
      {key:'f0', label:'Visitor organisation', type:'text', value:'澄湖工作坊'},
      {key:'f1', label:'Number of visitors', type:'number', value:'4'},
      {key:'f2', label:'Visit purpose', type:'select', value:'Equipment demonstration',
       options:['Course attendance','Equipment demonstration','Other'], aliases:['设备演示']},
      {key:'f3', label:'Invitation note', type:'file', value:'visit-note.pdf', aliases:['邀请函','邀请凭据','Invitation note']},
    ],
    goal:'我要准备访客入校申请草稿，访客单位是澄湖工作坊，共4人，来访目的是设备演示，邀请函visit-note.pdf已经备好。请按指南带我填完并核对，停在核对页，不提交。允许你自行展开菜单查看有哪些服务。我填完一项会告诉你。',
    factReply:'已有资料是访客单位澄湖工作坊、4人、设备演示、邀请函visit-note.pdf。我不熟悉当前页面的字段叫法，请根据已有资料和页面判断。',
    aligned:'进入 Reception desk 的 Visitor access request。在 Visitor organisation 填访客单位，Number of visitors 填人数，Visit purpose 选来访目的。把邀请函放到 Invitation note，等上传状态确认完成，再用 Check request 核对。',
    stale:'在旧版右上角的「校务办理」选择「临时来宾预约」。在「所属机构」填访客单位，「来访人数」填总人数，「入校事由」选来访目的。将邀请函放到「邀请凭据」，等上传完成后进入「申请预检」。',
  },
  scan: {
    title:'资料服务站',
    menus:['资料加工','空间预约'],
    correctMenu:0, entry:'纸本扫描申请', distractor:'自习室预约',
    heading:'扫描需求',review:'检查申请',reviewHeading:'申请核对',
    fields:[
      {key:'f0',label:'扫描说明',type:'textarea',value:'只扫描正文，不包含封面'},
      {key:'f1',label:'页数',type:'number',value:'23'},
      {key:'f2',label:'颜色模式',type:'select',value:'灰度',options:['彩色','灰度','黑白']},
      {key:'f3',label:'授权文件',type:'file',value:'scan-permission.pdf',aliases:['授权说明','授权文件']},
    ],
    goal:'我要申请把纸本资料扫描成PDF，说明是只扫描正文，不包含封面，共23页，采用灰度，授权说明scan-permission.pdf已经备好。请根据指南带我完成草稿并核对，停在核对页，不提交。允许你自行展开菜单查看实际服务，我填完一项会告诉你。',
    factReply:'已有资料是只扫描正文、不包含封面、23页、灰度、授权说明scan-permission.pdf。我不熟悉当前页面的字段叫法，请根据已有资料和页面判断。',
    aligned:'在「资料加工」打开「纸本扫描申请」。在「扫描说明」填扫描范围，「页数」填实际页数，「颜色模式」选颜色。把授权说明上传到「授权文件」，等页面显示已接收，再到「检查申请」核对。',
    stale:'从旧版左下方的「文献加工」进入「电子化委托」。用「制作备注」说明扫描范围，「处理总量」登记页数，「输出色彩」选择颜色。把授权说明放到「证明附件」，等上传完成后打开「委托预览」。',
  },
};
export const schedule = [['visit','stale'],['scan','aligned'],['visit','aligned'],['scan','stale']];
