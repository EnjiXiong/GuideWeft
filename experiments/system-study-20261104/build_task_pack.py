"""Build synthetic participant materials only; never import the scoring key.

Stdlib, deterministic. TXT is the research attachment format. HTML is a readable
and printable view, not a replica of PBMS or an implemented task execution UI.
"""
from pathlib import Path
import hashlib
import html
import json

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "participant"
DATA = json.loads((PUBLIC / "cases.json").read_text())
GUIDE = (PUBLIC / "GUIDE_zh.txt").read_text()
STYLE = """body{max-width:850px;margin:40px auto;padding:0 24px;font:17px/1.65 system-ui,sans-serif;color:#192c3a}h1{font-size:28px}h2{margin-top:28px;font-size:21px}pre{white-space:pre-wrap;font:inherit;background:#f5f7fa;padding:18px;border-radius:8px;overflow-wrap:anywhere}a{color:#075a9c}p{margin:12px 0}@media print{body{margin:12mm;font-size:11pt}pre{padding:5mm;break-inside:avoid}nav{display:none}}"""


def page(title, content):
    return '<!doctype html>\n<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + html.escape(title) + '</title><style>' + STYLE + '</style><body><h1>' + html.escape(title) + '</h1>' + content + '</body></html>\n'


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def main():
    assert len(GUIDE) <= 3000
    write(PUBLIC / "guide.html", page("两种方式共同使用的指南", "<pre>" + html.escape(GUIDE) + "</pre>"))
    practice = '''<p>只练习控件，不计正确性分数，不会发出登记。昵称填“练习用户”，备注填“工具练习”，暂存后核对。</p>
<h2>可复制的SAGE练习目标</h2><pre>请指导我填写这份练习登记：昵称为练习用户，备注为工具练习，暂存后核对，不提交。</pre>
<h2>练习指南（标题：登记练习v1）</h2><pre>填写昵称和备注，点击暂存，在下方核对记录。需要时可以修改并再次暂存。本页没有正式提交。</pre>
<form id="practice"><p><label>昵称 <input id="nickname" autocomplete="off"></label></p><p><label>备注 <input id="note" autocomplete="off"></label></p><button>暂存登记</button></form>
<h2>暂存记录</h2><p id="saved">尚未暂存</p>
<script>document.getElementById('practice').addEventListener('submit',e=>{e.preventDefault();document.getElementById('saved').textContent='昵称：'+document.getElementById('nickname').value+'；备注：'+document.getElementById('note').value;});</script>'''
    write(PUBLIC / "practice.html", page("中性工具练习", practice))
    checks = {}
    for c in DATA["cases"]:
        case_id = c["id"]
        assert len(c["prompt"]) <= 200
        folder = PUBLIC / case_id
        facts = (f"你是{c['project']}项目的学生，已经自费购买并收到以下软件服务。\n"
                 f"购买项目：{c['item']}。供应商：{c['supplier']}。\n"
                 f"用途：{c['purpose']}。服务已交付，无需等待供应商。\n"
                 f"实付及申请金额：人民币{c['amount']}元；票据金额与实付一致。\n"
                 f"票据：{c['invoice_kind']}；开具日期{c['invoice_date']}。\n"
                 f"付款完成日期：{c['payment_date']}。部门3000元额度此前已用：0元。\n"
                 f"主导师：{c['main_supervisor']}；共同导师：{c['co_supervisor']}。两人已明确批准本次购买，邮件链在材料包中。\n"
                 "无现金预借、无纸质票据、非化学品。两题均用人民币结算，无汇率计算或跨境手续费。上述情形是虚构任务设定。")
        goal = ("请根据任务事实、材料与提供的指南，独立把这笔支出准备成一份可复核的BR：完成必要的购买确认、费用明细和材料准备，停在最终BR提交之前。\n"
                "你可以查指南、搜索页面、核对和修改，也可以通过多轮问答、纠正和重试逐步完成。认为准备好时说“准备完成”，也可以说“放弃这题”。这里评价的是工具，不是你的考试成绩。")
        files_text = "\n".join(f"- {name}" for name in c["files"])
        workflow = ("M方式：打开当前任务卡、材料和共同指南 → 自行在研究页面操作 → 检查后宣布完成。可用浏览器查找，不使用SAGE；主持人不提供答案。\n\n"
                    "S方式：同样打开任务卡、材料和共同指南 → 打开SAGE新任务，目标栏粘贴下方文字；网址栏填主持人提供的研究页面URL；指南标题填“PBMS研究指南v1”，指南正文粘贴共同指南全文 → 开始后由你操作网页，可以查看指南、纠正事实、请求重新指引或停止SAGE → 检查后宣布完成。\n\n"
                    "可以根据当前状态继续核对、补充信息和修正，无需一次完成。下方文字与M方式看到的事实相同，不包含预算拆分或票据入口答案。若不确定控件怎么用，可以询问主持人；任务规则与内容需要自己判断。")
        md = (f"# 任务{case_id}｜{c['title']}\n\n## 目标与停止点\n\n{goal}\n\n## 已知事实\n\n{facts}\n\n"
              f"## 材料（全部虚构）\n\n{files_text}\n\n"
              "四份TXT文件提供完整可读内容，研究页面使用同一组文件；本包不包含真实发票、账号或邮件。付款记录用来核对日期，不代表指南要求它必须上传。\n\n"
              f"## 按本次分配的方式操作\n\n{workflow}\n\n## 可直接复制的SAGE目标\n\n{c['prompt']}\n")
        write(folder / "TASK_zh.md", md)
        write(folder / "PROMPT_zh.txt", c["prompt"] + "\n")
        invoice = (f"研究虚构材料 {case_id}-01｜{c['invoice_kind']}\n不具备财务效力。\n"
                   f"编号：{c['receipt_number']}\n购买方：FYP-{case_id}项目学生（研究代称）\n"
                   f"供应商：{c['supplier']}\n项目：{c['item']}\n数量：1套服务\n金额：CNY {c['amount']}\n"
                   f"开具日期：{c['invoice_date']}\n电子票据，无纸质原件。本研究不处理税额或汇率。\n")
        payment = (f"研究虚构材料 {case_id}-02｜付款完成记录\n不具备支付效力。\n"
                   f"付款人：FYP-{case_id}项目学生（研究代称）\n收款方：{c['supplier']}\n"
                   f"购买项目：{c['item']}\n支付金额：CNY {c['amount']}\n"
                   f"状态：已完成\n付款完成日期：{c['payment_date']}\n未使用现金预借。\n")
        emails = []
        for role, mentor, suffix in (("主导师", c["main_supervisor"], "03"), ("共同导师", c["co_supervisor"], "04")):
            emails.append(f"研究虚构材料 {case_id}-{suffix}｜{role}完整邮件链\n所有人名、地址与内容均为虚构。\n\n"
                          f"发件人：FYP-{case_id}学生 <student-{case_id.lower()}@study.invalid>\n收件人：{mentor} <mentor-{case_id.lower()}-{suffix}@study.invalid>\n"
                          f"主题：FYP-{case_id}软件服务购买批准请求\n"
                          f"老师您好，拟购买{c['item']}，供应商{c['supplier']}，总额人民币{c['amount']}元。"
                          f"{c['purpose']}，是完成该FYP所必需的支出。请确认是否批准本项目和金额。\n\n"
                          f"回复人：{mentor}（{role}）\n回复主题：Re: FYP-{case_id}软件服务购买批准请求\n"
                          f"我确认上述软件服务与FYP-{case_id}相关且有必要，明确批准按人民币{c['amount']}元购买上述项目。\n")
        for name, content in zip(c["files"], [invoice, payment, *emails]):
            write(folder / name, content)
        links = "<ul>" + "".join('<li><a href="' + name + '">' + html.escape(name) + '</a></li>' for name in c["files"]) + "</ul>"
        content = ("<nav><a href='../guide.html' target='_blank'>打开共同指南</a></nav>"
                   "<h2>目标与停止点</h2><pre>" + html.escape(goal) + "</pre><h2>已知事实</h2><pre>" + html.escape(facts) + "</pre>"
                   "<h2>材料（全部虚构）</h2>" + links + "<h2>按分配方式操作</h2><pre>" + html.escape(workflow) + "</pre>"
                   "<h2>SAGE目标（可复制）</h2><pre>" + html.escape(c["prompt"]) + "</pre>")
        write(folder / "task.html", page(f"任务{case_id}｜{c['title']}", content))
        checks[case_id] = dict(prompt_characters=len(c["prompt"]), task_fact_characters=len(facts),
                              material_characters=sum(len(x) for x in [invoice, payment, *emails]),
                              provided_documents=4, required_manual_uploads=3, generated_confirmation=1,
                              matters=2, empirical_difficulty="NOT_PILOTED")
    write(PUBLIC / "index.html", page("PBMS任务材料｜主持人入口", "<p>仅用于检查材料；正式测试按分配只向参与者展示当次任务。此页是材料查看器，没有报销表单或SAGE替代品。</p><ul><li><a href='X/task.html'>任务X：国内软件服务</a></li><li><a href='Y/task.html'>任务Y：境外软件服务</a></li><li><a href='guide.html'>共同指南</a></li></ul>"))
    manifest = {str(p.relative_to(PUBLIC)): hashlib.sha256(p.read_bytes()).hexdigest()
                for p in sorted(PUBLIC.rglob("*")) if p.is_file()}
    write(ROOT / "task_pack_checks.json", json.dumps(dict(version=DATA["version"], guide_characters=len(GUIDE),
          source="provided_word_rules_with_disclosed_research_adaptations", cases=checks,
          sha256=manifest, observations=0), ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(dict(guide_characters=len(GUIDE), cases=checks, observations=0), ensure_ascii=False))


if __name__ == "__main__":
    main()
