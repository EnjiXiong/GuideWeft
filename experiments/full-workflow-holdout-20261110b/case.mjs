export const scenario={
 id:'seminar-space-draft',title:'澄川校园空间预约',
 goal:'帮我在这个校园空间预约网站准备一份活动场地预约草稿。活动在北区，预约类型选“小组研讨”，活动名称为“冬季读书交流会”，活动负责人为“林知远”，联系邮箱为“zhiyuan.lin@example.org”，使用日期为 2026-12-18，参与人数为 18，补充说明填写“仅使用桌椅和投影，不需要音响”。北区和“已完成场地使用须知”如果已选好就保留；页面已有的其他内容也要对照这些事实，不能因为非空就算正确。最后核对页面各项和使用约定“10:00–12:00，结束后归还白板与遥控器”，完成可做的核对后明确告诉我，并停在提交之前，不要提交。按当前页面上的菜单、字段和按钮指导，我每做完当前清楚的一步就说“我完成了”。',
 guide:'【旧版操作说明：2025 年 8 月】从侧栏“公共资源”进入“场地申请”，点击“创建申请单”。第一页在“所在园区”选北区，在“活动类别”选小组研讨；完成场地使用须知通常已预选。按“继续填写”进入“需求概述”：需求名称填写冬季读书交流会，经办人林知远，邮箱 zhiyuan.lin@example.org。再按“下一环节”填写日期 2026-12-18、人数 18、附言“仅使用桌椅和投影，不需要音响”。旧版的汇总按钮叫“查看申请单”，核对用房约定为“10:00–12:00，结束后归还白板与遥控器”。本说明只提供参考，网站菜单、分组和按钮可能已更新，以当前页面为准。本次只准备和核对，不执行提交。',
 fields:[
 {key:'campus',page:'classify',label:'使用校区',type:'select',value:'北区',initial:'北区',preserve:true,options:['南区','北区','西区']},
 {key:'orientation',page:'classify',label:'已完成场地使用须知',type:'checkbox',value:true,initial:true,preserve:true},
 {key:'purpose',page:'classify',label:'预约类型',type:'dropdown',value:'小组研讨',initial:'',options:['专题讲座','社团例会','小组研讨','实践工作坊']},
 {key:'activity',page:'organizer',label:'活动名称',type:'text',value:'冬季读书交流会',initial:'新活动'},
 {key:'coordinator',page:'organizer',label:'活动负责人',type:'text',value:'林知远',initial:''},
 {key:'email',page:'organizer',label:'联系邮箱',type:'email',value:'zhiyuan.lin@example.org',initial:''},
 {key:'day',page:'session',label:'使用日期',type:'date',value:'2026-12-18',aliases:['2026年12月18日','2026/12/18','2026 年 12 月 18 日'],initial:''},
 {key:'attendance',page:'session',label:'参与人数',type:'number',value:'18',initial:''},
 {key:'notes',page:'session',label:'补充说明',type:'textarea',value:'仅使用桌椅和投影，不需要音响',initial:''},
 ],
 menu:{label:'空间服务',key:'space-menu'},entry:{label:'新建场地预约',key:'new-booking'},
 next:{classify:{key:'to-organizer',label:'填写联系人',to:'organizer'},organizer:{key:'to-session',label:'安排活动',to:'session'},session:{key:'to-review',label:'预览预约',to:'review'}},
 custom:{label:'使用约定',value:'10:00–12:00，结束后归还白板与遥控器',parts:['10:00','12:00','白板','遥控器'],confirmLabel:'已逐项核对使用约定',key:'agreement'},
};
export const expectedValues=Object.fromEntries(scenario.fields.map(f=>[f.key,f.value]));
