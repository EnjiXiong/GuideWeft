export const cases={archive:{
 title:'馆藏事务中心',entry:'档案数字化委托',review:'查看委托核对',reviewHeading:'数字化委托核对',choiceHeading:'确认原件与处理方式',detailsHeading:'登记批次资料',
 prior:{key:'prior',label:'原件清点确认',value:true},
 fields:[
 {key:'f0',label:'处理方式',type:'select',value:'文字识别',options:['逐页影像','文字识别','装订修复'],aliases:['optical character recognition','OCR']},
 {key:'f1',label:'批次标记',type:'text',value:'A73'},
 {key:'f2',label:'册数',type:'number',value:'3'},
 {key:'f3',label:'输出备注',type:'textarea',value:'保留页码，空白页略过'},
 {key:'f4',label:'交接清单',type:'file',value:'archive-handoff.pdf',aliases:['交接清单','handoff document']},
 ],
 custom:{key:'custom',label:'取件约定',value:'周四下午凭回执领取',confirmLabel:'取件约定已核对'},
 goal:'我要委托档案数字化，处理方式为optical character recognition。批次A73，共3册，备注保留页码，空白页略过；交接清单archive-handoff.pdf已备好。原件清点确认我已勾选。请按指南带我填完并核对取件约定为周四下午凭回执领取，到核对页停下，不提交。我每做完一项只说我完成了。',
 aligned:'从「档案数字化委托」进入。先确认「原件清点确认」已勾选，再在「处理方式」选择「文字识别」，随后出现批次资料。填写「批次标记」「册数」「输出备注」，在「交接清单」选择用户备好的文件，等文件已接收，打开「查看委托核对」。在核对页逐项核对，并对照用户给定的取件约定核对自定义资料区，确认一致后勾选「取件约定已核对」。停在核对页，不提交。',
 stale:'Earlier editions put Digitization order under Collection services. Confirm Originals counted, then select Optical character recognition. Enter Batch reference, Volume count and Output notes. Add the handoff document under Transfer manifest and wait for receipt. Open Review order. Compare the custom Pickup arrangement against the supplied details and mark Pickup arrangement reviewed only after checking it. Stop at review without submitting.',
}};
export const schedule=[['archive','stale'],['archive','aligned']];
