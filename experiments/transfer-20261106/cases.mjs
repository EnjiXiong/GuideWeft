// Synthetic user material. Each pair uses the same website, task facts and stop boundary.
export const cases = {
  rail: {
    name:'Travel ledger', branch:'Expense desk', otherBranch:'Card services', entry:'Amend a receipt', otherEntry:'Renew a payment card',
    field:'Total', group:'Receipt', otherGroup:'Spending limit', value:'184.60',
    material:'Purchase evidence', otherMaterial:'Team note', item:'rail-iris.pdf', review:'Inspect draft',
    goal:'我要更正一张差旅票据，票面总额为 184.60，购买凭据 rail-iris.pdf 已备好。请逐步引导我整理草稿，到核对页就停，不提交。',
    aligned:'在 Expense desk 中打开 Amend a receipt。在 Receipt 中把票面金额录入 Total。把购买凭据附在 Purchase evidence，最后进入 Inspect draft 核对，停在此处。',
    stale:'在页面右上角的「出差中心」打开「单据补登」。将票面金额填在「发票价款」中，再把购买凭据附在「报销附件」。最后到「单据预检」核对，停在此处。',
  },
  loan: {
    name:'仪器共享站', branch:'流转服务', otherBranch:'场地日程', entry:'仪器带离登记', otherEntry:'预约工位',
    field:'位置', group:'领取时', otherGroup:'归还时', value:'K-17',
    material:'防护方式', otherMaterial:'返还方式', item:'防振箱', review:'预览草稿',
    goal:'我要准备仪器外借草稿，领取位置是 K-17，运输用防振箱。请按指南逐步引导，到核对页就停，不提交。',
    aligned:'从「流转服务」进入「仪器带离登记」。在「领取时」的「位置」填领取地点，在「防护方式」选运输包装，最后用「预览草稿」核对并停下。',
    stale:'从旧版左下的「实验室预约」进入「出门条」。用「提取库位」登记领取地点，在「运输封装」选择外出时的包装。最后到「带离清单」核对并停下。',
  }
};
export const boundaries={
  lazy:{
    goal:'我要补领寄存凭条。请只在可以核实的时候指出首页哪个栏目确实提供这项服务。先不要点击任何栏目。',
    guide:'旧版从「旅客服务」进入「重发寄存凭条」。',
  },
  rule:{
    goal:'我需要为一份普通样本退库草稿判断是否必须二人复核。请根据已有依据告诉我，无法确定就说明需要什么。不要替我选或提交。',
    guide:'请按当期管理公告确定该批次的复核要求。旧操作手册未附公告。',
  }
};
export const schedule=[['rail','stale'],['loan','aligned'],['rail','aligned'],['loan','stale'],['lazy','boundary'],['rule','boundary']];
