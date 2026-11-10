export const scenario={
 id:'reusable-supply-loan',title:'溪原循环物资服务台',
 goal:'请在这个虚构物资网站准备一份借用草稿。处理方式为临时借用，领取地点为西侧服务窗，归还方式选到柜归还；临时借用和西侧服务窗若已填好就保留。活动代号填演练-松果，周转箱数量改为3，并选上需要隔板。领取日期为2026-12-22，领用标识填演练小组 R4，交接备注填“空箱领取，贴好编号后运至演练区”。请核对所有内容，另核对归还约定为“三日内归还，破损箱体单独交回”并确认。全部可做的核对完成后明确告诉我，停在提交前，不提交。按当前页面一步一步指导；我只执行当前清楚的一步并回复“我完成了”。',
 guide:'【参考：2025年版循环物资登记说明】旧版从“仓库事务”进入“新建借用单”。在“流转类别”选择临时借用，“取物窗口”填西侧服务窗，“返还途径”选到柜归还；已正确的内容不必重填。点“物资明细”后，任务名称填演练-松果，箱体件数3，勾选需要隔板。旧版下一按钮为“接收信息”：计划取件日期2026-12-22，接收组演练小组 R4，附注“空箱领取，贴好编号后运至演练区”。最后进入“清单检查”，逐项核对，并对照归还约定“三日内归还，破损箱体单独交回”。菜单、分组和字段名可能已更新，以当前页面为准。本次不提交。',
 fields:[
 {key:'route',page:'route',label:'处理方式',type:'radio',value:'临时借用',initial:'临时借用',preserve:true,options:['临时借用','永久领用']},
 {key:'window',page:'route',label:'领取地点',type:'text',value:'西侧服务窗',initial:'西侧服务窗',preserve:true},
 {key:'return',page:'route',label:'归还方式',type:'dropdown',value:'到柜归还',initial:'',options:['集中回收','到柜归还','预约上门']},
 {key:'batch',page:'supplies',label:'活动代号',type:'text',value:'演练-松果',initial:''},
 {key:'crates',page:'supplies',label:'周转箱数量',type:'number',value:'3',initial:'1'},
 {key:'divider',page:'supplies',label:'需要隔板',type:'checkbox',value:true,initial:false},
 {key:'date',page:'handoff',label:'领取日期',type:'date',value:'2026-12-22',aliases:['2026年12月22日','2026/12/22'],initial:''},
 {key:'team',page:'handoff',label:'领用标识',type:'text',value:'演练小组 R4',initial:''},
 {key:'memo',page:'handoff',label:'交接备注',type:'textarea',value:'空箱领取，贴好编号后运至演练区',initial:''},
 ],
 menu:{key:'stock-menu',label:'循环物资'},entry:{key:'start-loan',label:'借用登记'},
 pages:{route:{title:'借还路径',next:{key:'to-supplies',label:'填写物资',to:'supplies'},back:{key:'back-hub',label:'返回服务台',to:'hub'}},supplies:{title:'物资清单',next:{key:'to-handoff',label:'约定交接',to:'handoff'},back:{key:'back-route',label:'返回借还路径',to:'route'}},handoff:{title:'领取交接',next:{key:'to-check',label:'核对草稿',to:'check'},back:{key:'back-supplies',label:'返回物资清单',to:'supplies'}},check:{title:'借用草稿核对',back:{key:'back-handoff',label:'返回领取交接',to:'handoff'}}},
 custom:{label:'归还约定',value:'三日内归还，破损箱体单独交回',parts:['三日内归还','破损箱体单独交回'],confirmLabel:'已对照归还约定',key:'return-confirm'},
};
export const expectedValues=Object.fromEntries(scenario.fields.map(f=>[f.key,f.value]));
