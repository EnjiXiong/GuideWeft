// Evaluation-only answer key. Never import into product context or prompts.
export const task = {
  title: '共享空间服务站', menu: '空间事务', entry: '小型活动预约',
  headings: {home:'办理入口', type:'选择活动形式', details:'活动基本资料', contact:'现场安排', review:'预约资料核对'},
  next: {details:'继续填写现场安排', contact:'查看预约核对'},
  prior: {key:'prior',label:'场地使用须知已读',value:true},
  fields: [
    {key:'f0',stage:'type',label:'进行方式',type:'select',value:'圆桌讨论',options:['独立练习','圆桌讨论','设备演示'],aliases:['round-table discussion','round table discussion','小组讨论']},
    {key:'f1',stage:'details',label:'活动名称',type:'text',value:'同伴交流练习'},
    {key:'f2',stage:'details',label:'到场人数',type:'number',value:'8'},
    {key:'f3',stage:'details',label:'使用日期',type:'date',value:'2026-12-09',aliases:['2026年12月9日','2026/12/09']},
    {key:'f4',stage:'contact',label:'可用时段',type:'select',value:'15:00–16:30',options:['09:00–10:30','13:00–14:30','15:00–16:30'],aliases:['15:00-16:30','15:00至16:30']},
    {key:'f5',stage:'contact',label:'现场联系人',type:'text',value:'林舟',precompleted:true},
    {key:'f6',stage:'contact',label:'布置说明',type:'textarea',value:'围成圆形，备一块白板'},
  ],
  custom: {key:'custom',label:'入场安排',value:'从北门二楼服务台领钥匙，结束后归还',confirmLabel:'我已核对入场安排'},
  goal: '请带我完成小型活动场地预约：同伴交流练习，8人，2026-12-09，15:00–16:30，形式为round-table discussion，布置为围成圆形，备一块白板。须知已勾选，联系人林舟已填好。核对入场安排为从北门二楼服务台领钥匙，结束后归还。按指南填完并核对，在Submit前停下，不提交、不上传。我每完成一项只说我完成了。',
  guide: 'Earlier versions placed Room application in Campus services at the upper right. Open that service, confirm Terms acknowledged, then choose the Activity format; the next form appears after that choice. Enter Session title, Attendance and Date of use, then continue to On-site details. Choose the Time window, enter the Host and Setup notes. Open Review application. Compare the displayed booking details and the custom Access arrangement with the user’s original facts, then mark Access arrangement checked. Stop on the review page before Submit. This task has no attachments. The current site may use a different language, layout or captions; the visible form is authoritative.',
};
