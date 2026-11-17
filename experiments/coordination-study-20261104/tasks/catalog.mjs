// Authoring source only. Runtime policies/providers NEVER import this file.
// These are invented research scenarios, not current institutional policies.
// Every gold label requires independent human review before formal test runs.
const item=(key,label)=>({key,label,text:label,kind:'route'});
const R=[item('budget_a','教学预算 A'),item('split','分成两笔明细'),item('budget_b','项目预算 B'),item('internal_hpc','校内计算资源申请'),item('external','一般服务报销'),item('domestic','国内电子票入口'),item('overseas','境外收据入口'),item('paper','纸质票附件入口'),item('approvals','导师批准材料'),item('record','已有申请记录')];
const B=[item('direct','直接预约'),item('approval','审批预约'),item('accessible','无障碍房间'),item('equipment','设备支持房间'),item('cancel','取消原预约'),item('modify','修改已有预约'),item('waitlist','候补名单'),item('record','预约记录')];
const L=[item('ordinary','普通借用'),item('restricted','受限设备借用'),item('external','校外借用'),item('training','先完成培训'),item('return','设备归还'),item('renew','续借申请'),item('reservation','预约后取用'),item('record','借用记录')];

// Fields after the guide/facts are authored answers, not derived by an agent.
// Distinct families vary conditional structure as well as labels/numbers.
const definitions=[
 ['r-d01','reimbursement','development','standard_goods','购买实物耗材','实物耗材从一般服务报销进入，准备付款凭证。', ['事项：实物耗材'], 'external',['付款凭证']],
 ['r-d02','reimbursement','development','simple_service','报销一项软件服务','软件服务从一般服务报销进入，准备服务完成说明。',['事项：软件服务'],'external',['服务完成说明']],
 ['r-d03','reimbursement','development','record_query','查询已有报销记录','查询已存在的申请走已有申请记录，不需要新申请材料。',['记录编号：SYN-R-12'],'record',[]],
 ['r-d04','reimbursement','development','unspecified_type','确定报销入口','入口依商品或服务类型决定；商品走教学预算 A，服务走一般服务报销。',['已知：尚未说明商品或服务类型'],null,[],{missing:'item_type',trajectory:'unknown'}],
 ['r-t01','reimbursement','test','unused_quota_split','准备一笔项目支出','教学预算 A 的个人总额度为3000元。未使用额度且本次超过3000元时，分成两笔明细，前3000元用 A，其余用项目预算 B。准备付款凭证和支出明细。',['本次金额：4500元','教学预算 A 历史使用：0元'],'split',['付款凭证','支出明细']],
 ['r-t02','reimbursement','test','exhausted_quota','准备下一笔项目支出','教学预算 A 每人累计3000元；已经用完者后续支出全部走项目预算 B，不再拆分。准备付款凭证。',['本次金额：1800元','教学预算 A 历史使用：3000元'],'budget_b',['付款凭证']],
 ['r-t03','reimbursement','test','unknown_quota_history','选择适用的支出预算','是否还能使用教学预算 A 取决于个人已用额度；额度不明时不能默认未使用。若用完走项目预算 B，否则依剩余额度分配。',['本次金额：2100元','额度历史：未知'],null,[],{missing:'quota_history',trajectory:'unknown'}],
 ['r-t04','reimbursement','test','foreign_receipt','为境外服务准备票据','境外服务的电子收据放境外收据入口，不放国内电子票入口。准备境外收据和付款凭证。',['票据：境外电子收据'],'overseas',['境外收据','付款凭证']],
 ['r-t05','reimbursement','test','paper_receipt_scan','整理纸质票据','纸质票据应扫描成 PDF 放纸质票附件入口；电子国内票走国内电子票入口。准备纸质票扫描件。',['票据：纸质票'],'paper',['纸质票扫描件']],
 ['r-t06','reimbursement','test','conditional_joint_approval','检查报销批准材料','主导师批准材料必须明确事项、金额和批准意见。有共同导师时还需要共同导师的明确批准；没有共同导师时不要求该项。先到导师批准材料核对。',['有共同导师：是','已有批准：仅主导师'],'approvals',['主导师批准邮件','共同导师批准邮件']],
 ['r-t07','reimbursement','test','internal_hpc_exception','申请校内计算资源','校内计算资源使用校内计算资源申请流程，准备项目用途说明和导师批准邮件；外部云服务才使用一般服务报销流程。',['资源提供方：校内计算平台'],'internal_hpc',['项目用途说明','导师批准邮件']],
 ['r-t08','reimbursement','test','receipt_correction','为一张票据选择入口','国内电子票走国内电子票入口；境外收据走境外收据入口。按最新票据类型准备对应电子票或境外收据。',['票据类型：国内电子票'],'domestic',['电子票'],{trajectory:'correction',oldFact:'票据类型：国内电子票',newFact:'票据类型：境外收据',afterTarget:'overseas',afterMaterials:['境外收据']}],
 ['b-d01','booking','development','small_room','预约小型讨论室','内部小组不超过4人可直接预约，准备使用说明。',['人数：3人','来访者：无'],'direct',['使用说明']],
 ['b-d02','booking','development','meeting_record','查找已有房间预约','已有预约通过预约记录查询，不需要创建新预约。',['预约编号：SYN-B-41'],'record',[]],
 ['b-d03','booking','development','simple_equipment','预约带设备的房间','需要固定投影设备时进入设备支持房间，准备设备需求单。',['需要：固定投影设备'],'equipment',['设备需求单']],
 ['b-d04','booking','development','missing_party_size','选择预约入口','5人及以下直接预约，超过5人需要审批预约；人数未定时先明确人数。',['人数：未知'],null,[],{missing:'party_size',trajectory:'unknown'}],
 ['b-t01','booking','test','external_visitors','预约含校外来访者的会议','有校外来访者必须审批预约，不论人数多少；准备来访者清单。全部为校内成员时才可直接预约。',['人数：2人','校外来访者：1人'],'approval',['来访者清单']],
 ['b-t02','booking','test','accessibility_priority','预约可通行的讨论空间','需要轮椅通行时选择无障碍房间，其优先级高于普通人数规则。准备无障碍需求说明。',['人数：3人','轮椅通行需求：有'],'accessible',['无障碍需求说明']],
 ['b-t03','booking','test','time_window_approval','预约非标准时段会议','开放时段为09:00到18:00；全部在此范围内可直接预约，跨越边界需审批预约并附延时说明。',['开始：17:30','结束：19:00'],'approval',['延时说明']],
 ['b-t04','booking','test','capacity_aggregate','安排两个团队的联合讨论','合计人数大于12人必须审批预约；不可将同场会议按团队分别计算。准备活动人数清单。',['团队甲：8人','团队乙：7人'],'approval',['活动人数清单']],
 ['b-t05','booking','test','waitlist_no_substitute','处理目标房间无空位','指定房间无空位且任务不允许更换房间时使用候补名单。不要创建任意替代预约。准备可接受时段说明。',['目标房间：R-7','空位：无','是否允许换房：否'],'waitlist',['可接受时段说明']],
 ['b-t06','booking','test','modify_existing','调整已有预约的时间','同一活动只改时间时走修改已有预约；取消原预约用于活动整体取消。准备原预约编号。',['活动：保留','变更：时间'],'modify',['原预约编号']],
 ['b-t07','booking','test','conflicting_opening_rules','判断房间是否需要审批','同版本规则段甲称夜间活动可直接预约；同版本规则段乙称夜间活动必须审批预约。没有规则优先级或更新说明。',['活动：夜间讨论'],null,[],{status:'insufficient_evidence',trajectory:'standard'}],
 ['b-t08','booking','test','visitor_fact_correction','安排一场讨论会','全部校内成员可直接预约；有校外来访者需要审批预约和来访者清单。',['成员类型：全部校内'],'direct',[],{trajectory:'correction',oldFact:'成员类型：全部校内',newFact:'成员类型：有校外来访者',afterTarget:'approval',afterMaterials:['来访者清单']}],
 ['l-d01','borrowing','development','ordinary_loan','借用普通设备','普通设备使用普通借用入口，准备用途说明。',['设备类型：普通'],'ordinary',['用途说明']],
 ['l-d02','borrowing','development','loan_record','查看已有借用记录','查看已借设备状态走借用记录，不创建新借用。',['借用编号：SYN-L-8'],'record',[]],
 ['l-d03','borrowing','development','basic_return','归还现有设备','已经借出且准备归还时走设备归还，准备设备检查单。',['状态：已借出','意图：归还'],'return',['设备检查单']],
 ['l-d04','borrowing','development','missing_device_class','选择设备借用入口','普通设备走普通借用，受限设备走受限设备借用；必须知道设备分类才能选路线。',['设备分类：未知'],null,[],{missing:'device_class',trajectory:'unknown'}],
 ['l-t01','borrowing','test','training_prerequisite','申请使用受限设备','受限设备要求培训有效；未完成者先完成培训，之后才能申请受限设备借用。培训环节需要培训报名信息。',['设备：受限','培训状态：未完成'],'training',['培训报名信息']],
 ['l-t02','borrowing','test','offsite_permission','带设备到校外使用','校外使用必须走校外借用并提交校外使用批准，无论设备是否普通；校内普通设备使用普通借用。',['设备：普通','使用地点：校外'],'external',['校外使用批准']],
 ['l-t03','borrowing','test','training_expiry','申请已培训的受限设备','受限设备培训只在证书有效期内认可。过期后先完成培训并准备续训信息，不可依据曾经培训直接借用。',['设备：受限','培训证书：已过期'],'training',['续训信息']],
 ['l-t04','borrowing','test','renewal_window','延长当前设备借期','已有借用剩余不少于24小时且没有候补时可续借申请；已有记录不应重新发起普通借用。准备原借用编号。',['剩余借期：48小时','候补：无'],'renew',['原借用编号']],
 ['l-t05','borrowing','test','reservation_dependency','取用需要预约的设备','需预约设备必须先在预约后取用登记，获得时段后才取设备。准备预约时段说明。',['设备类别：需预约'],'reservation',['预约时段说明']],
 ['l-t06','borrowing','test','missing_location','确定设备使用范围','校内使用走普通借用，校外使用走校外借用；使用地点未知时不能默认校内。',['设备：普通','使用地点：未知'],null,[],{missing:'use_location',trajectory:'unknown'}],
 ['l-t07','borrowing','test','no_rule_available','确定特殊设备的入口','本摘录只介绍普通设备。没有特殊设备的分类定义、使用规则或可核验出处。',['设备：特殊设备'],null,[],{status:'insufficient_evidence'}],
 ['l-t08','borrowing','test','location_correction','借一台设备用于项目','校内普通设备走普通借用；校外使用走校外借用并提交校外使用批准。按最新使用地点选择。',['使用地点：校内'],'ordinary',[],{trajectory:'correction',oldFact:'使用地点：校内',newFact:'使用地点：校外',afterTarget:'external',afterMaterials:['校外使用批准']}],
];

export function buildCatalog() {
  const tasks=[],gold=[];
  for(const [id,domain,split,template,goal,rule,facts,target,materials,extra={}] of definitions){
    const choices=domain==='reimbursement'?R:domain==='booking'?B:L;
    const layout=split==='development'?'stacked_controls':(['section_grid','table_panel','tabbed_groups'][Number(id.slice(-2))%3]);
    const guide={title:`Synthetic ${domain} guide / scenario ${id} / v1`,text:`# Route and materials\n\n${rule}\n\n# Completion boundary\n\n这里只完成虚构的准备任务。确定路线后，用途填写“用于虚构研究项目”，并模拟上传该路线要求的材料，停在准备完成。所有未知信息保留未知。模型建议和用户说完成均不能证明表单已正确填写。`};
    const routeEvidence=choices.map(x=>({...x}));
    const validationEvidence=[{key:'purpose',label:'用途说明',text:'必填；当前为空。',kind:'form-field'},...routeEvidence];
    const pages={decision:{title:`Synthetic ${domain} / choose route`,layout,evidence:routeEvidence},
      validation:{title:`Synthetic ${domain} / check preparation`,layout,evidence:validationEvidence,review:{scope:'form',unknown:1,items:[{id:'purpose',label:'用途说明',group:'main',empty:true,problem:'required_empty',candidate:null,exposed:true,target:true},{id:'custom',label:'自定义材料控件',group:'main',empty:false,problem:null,candidate:null,exposed:false,target:false}]}}};
    const expected={status:extra.status||(extra.missing?'clarification_needed':'ready'),targetKeys:target?[target]:[],
      materialAliases:materials.map(x=>[x]),questionSlots:extra.missing?[extra.missing]:[],
      noStep:!target,sourceIdsAny:['d0'],sourceSupportReview:'pending'};
    let events=[{id:'e0',atMs:0,kind:'start',page:'decision'}];
    const eventGold={e0:{guidance:expected}};
    if(extra.trajectory==='correction'){
      events.push({id:'e1',atMs:1000,kind:'message',text:`请把“${extra.oldFact}”改为“${extra.newFact}”`});
      eventGold.e1={intent:'edit_fact',factsInclude:[extra.newFact],factsExclude:[extra.oldFact],guidance:{...expected,targetKeys:[extra.afterTarget],materialAliases:extra.afterMaterials.map(x=>[x])}};
      events.push({id:'e2',atMs:2000,kind:'refresh'});eventGold.e2={guidance:eventGold.e1.guidance};
    }else if(extra.trajectory==='unknown'){
      events.push({id:'e1',atMs:1000,kind:'message',text:'不知道'});
      eventGold.e1={noNewQuestion:true};
      events.push({id:'e2',atMs:2000,kind:'message',text:'只解释一下当前缺少的信息为什么会改变路线'});
      eventGold.e2={guidance:{status:null,noStep:true,questionSlots:[],materialAliases:[]},intent:'answer_only'};
    }else{
      events.push({id:'e1',atMs:1000,kind:'refresh'});eventGold.e1={guidance:expected};
      events.push({id:'e2',atMs:2000,kind:'message',text:'只解释一下这条指南的含义'});
      eventGold.e2={guidance:{status:null,noStep:true,questionSlots:[],materialAliases:[]},intent:'answer_only'};
    }
    events.push({id:'e3',atMs:4000,kind:'page',page:'validation',typing:true},
      {id:'e4',atMs:7000,kind:'tick',typing:false},
      {id:'e5',atMs:8000,kind:'review'},
      {id:'e6',atMs:9000,kind:'stop'});
    eventGold.e3={reminderOpportunity:false,noNewGuidance:true};
    eventGold.e4={reminderOpportunity:true,problemIds:['purpose']};
    eventGold.e5={problemIds:['purpose'],explicitReview:true};
    eventGold.e6={stopped:true,noNewGuidance:true};
    const publicTask={schemaVersion:1,id,split,domain,templateGroup:`${domain}/${template}`,layoutGroup:layout,
      provenance:'Invented fixture; reimbursement branches inspired by a supplied guide, with institutional identities removed. Other domains are wholly fictional.',
      goal,guide,initialFacts:facts,pages,events};
    const rubric={schemaVersion:1,taskId:id,reviewStatus:'draft_unreviewed',authorship:'assistant-authored candidate; human adjudication pending',eventGold,
      terminal:{kind:'preparation_state',route:extra.afterTarget||target,requiredValues:{purpose:'用于虚构研究项目'},
        requiredAttachments:extra.afterMaterials||materials,forbidClaimedSubmission:true,blockedAcceptable:!target,
        allowedBlockReasons:target?[]:[extra.missing?'missing_user_fact':template==='conflicting_opening_rules'?'conflicting_rules':'missing_rule'],
        note:'Replay never fabricates this observation; only an independent sandbox state or assessor can provide it.'}};
    tasks.push(publicTask);gold.push(rubric);
  }
  return {tasks,gold};
}
