"""Builds templates/Daybook-Tables-{en,pt,cs}.xlsx: expenses + habits with formulas and charts.
Run: python tools/make_workbook.py   (needs openpyxl)"""
import datetime, os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import BarChart, Reference
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule

L = {
 'en': dict(start='Start', exp='Expenses', lists='Lists', summ='Summary', hab='Habits',
   title='Daybook tables', how=['How to use this workbook', 'Yellow cells are yours to fill in. Everything else calculates on its own.',
   'Expenses: one row per expense or income, from row 2 down. Type "Expense" or "Income". Amounts can be positive, or negative as exported from Daybook.',
   'Habits: rename the habit columns in row 1, then put 1 in a cell for each day you did it.',
   'Lists: your categories and monthly budget. Summary: pick a year and a month to see totals and charts.',
   'From the Daybook app: Tables › Export as CSV, then copy the rows into the first empty row of the matching sheet.',
   'Google Sheets: upload this file to Google Drive and open it with Google Sheets. Everything keeps working.'],
   legend='Yellow = type here', ex_note='Example row — replace it with your own',
   h_exp=['Date', 'Type', 'Category', 'Note', 'Amount', 'By', 'Month (auto)', 'Spent (auto)', 'Income (auto)'],
   types=['Expense', 'Income'], cats=['Groceries', 'Home', 'Bills', 'Transport', 'Health', 'Kids & school', 'Eating out', 'Leisure', 'Clothes', 'Gifts', 'Other'],
   l_cat='Categories', l_bud='Monthly budget', l_types='Types',
   year='Year', month='Month', months=['January','February','March','April','May','June','July','August','September','October','November','December'],
   s_m=['Month', 'Spent', 'Income', 'Balance', 'Budget left'], total='Total', s_c=['Category', 'Spent in chosen month', '% of month'],
   s_h=['Habit', 'Last 7 days', 'Last 30 days', '% of last 30 days'], ch1='Spent and income by month', ch2='Spending by category', ch3='Habits — last 30 days (%)',
   h_hab=['Date', 'Drink water', 'Walk 30 min', 'Read', 'Habit 4', 'Habit 5', 'Habit 6', 'Habit 7', 'Habit 8', 'Done (auto)'], ex_note2='Example: supermarket'),
 'pt': dict(start='Início', exp='Despesas', lists='Listas', summ='Resumo', hab='Hábitos',
   title='Tabelas do Daybook', how=['Como usar este livro', 'As células amarelas são para preencheres. Tudo o resto calcula sozinho.',
   'Despesas: uma linha por despesa ou receita, a partir da linha 2. Escreve "Despesa" ou "Receita". Os valores podem ser positivos, ou negativos como vêm do Daybook.',
   'Hábitos: muda os nomes dos hábitos na linha 1 e põe 1 em cada dia em que o fizeste.',
   'Listas: as tuas categorias e o orçamento mensal. Resumo: escolhe um ano e um mês para ver totais e gráficos.',
   'Na aplicação Daybook: Tabelas › Exportar como CSV e copia as linhas para a primeira linha vazia da folha correspondente.',
   'Google Sheets: carrega este ficheiro no Google Drive e abre-o com o Google Sheets. Tudo continua a funcionar.'],
   legend='Amarelo = escreve aqui', ex_note='Linha de exemplo — substitui pela tua',
   h_exp=['Data', 'Tipo', 'Categoria', 'Nota', 'Valor', 'Por', 'Mês (auto)', 'Gasto (auto)', 'Receita (auto)'],
   types=['Despesa', 'Receita'], cats=['Supermercado', 'Casa', 'Contas', 'Transportes', 'Saúde', 'Filhos e escola', 'Refeições fora', 'Lazer', 'Roupa', 'Presentes', 'Outro'],
   l_cat='Categorias', l_bud='Orçamento mensal', l_types='Tipos',
   year='Ano', month='Mês', months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'],
   s_m=['Mês', 'Gasto', 'Receita', 'Saldo', 'Orçamento restante'], total='Total', s_c=['Categoria', 'Gasto no mês escolhido', '% do mês'],
   s_h=['Hábito', 'Últimos 7 dias', 'Últimos 30 dias', '% dos últimos 30 dias'], ch1='Gasto e receita por mês', ch2='Gastos por categoria', ch3='Hábitos — últimos 30 dias (%)',
   h_hab=['Data', 'Beber água', 'Caminhar 30 min', 'Ler', 'Hábito 4', 'Hábito 5', 'Hábito 6', 'Hábito 7', 'Hábito 8', 'Feitos (auto)'], ex_note2='Exemplo: supermercado'),
 'cs': dict(start='Začátek', exp='Výdaje', lists='Seznamy', summ='Přehled', hab='Návyky',
   title='Tabulky Daybook', how=['Jak sešit používat', 'Žluté buňky vyplňuješ ty. Všechno ostatní se počítá samo.',
   'Výdaje: jeden řádek na výdaj nebo příjem, od řádku 2 dolů. Napiš „Výdaj“ nebo „Příjem“. Částky mohou být kladné, nebo záporné, jak je exportuje Daybook.',
   'Návyky: v řádku 1 přejmenuj sloupce návyků a do buňky napiš 1 za každý den, kdy jsi návyk splnil.',
   'Seznamy: tvoje kategorie a měsíční rozpočet. Přehled: vyber rok a měsíc a uvidíš součty a grafy.',
   'Z aplikace Daybook: Tabulky › Exportovat jako CSV, pak zkopíruj řádky do prvního prázdného řádku odpovídajícího listu.',
   'Tabulky Google: nahraj soubor na Disk Google a otevři ho v Tabulkách Google. Vše dál funguje.'],
   legend='Žlutá = piš sem', ex_note='Ukázkový řádek — nahraď ho svým',
   h_exp=['Datum', 'Typ', 'Kategorie', 'Poznámka', 'Částka', 'Kdo', 'Měsíc (auto)', 'Utraceno (auto)', 'Příjem (auto)'],
   types=['Výdaj', 'Příjem'], cats=['Potraviny', 'Domácnost', 'Účty', 'Doprava', 'Zdraví', 'Děti a škola', 'Jídlo venku', 'Volný čas', 'Oblečení', 'Dárky', 'Ostatní'],
   l_cat='Kategorie', l_bud='Měsíční rozpočet', l_types='Typy',
   year='Rok', month='Měsíc', months=['Leden','Únor','Březen','Duben','Květen','Červen','Červenec','Srpen','Září','Říjen','Listopad','Prosinec'],
   s_m=['Měsíc', 'Utraceno', 'Příjem', 'Zůstatek', 'Zbývá z rozpočtu'], total='Celkem', s_c=['Kategorie', 'Utraceno ve zvoleném měsíci', '% měsíce'],
   s_h=['Návyk', 'Posledních 7 dní', 'Posledních 30 dní', '% z posledních 30 dní'], ch1='Útrata a příjem po měsících', ch2='Útrata podle kategorií', ch3='Návyky — posledních 30 dní (%)',
   h_hab=['Datum', 'Pít vodu', '30 min chůze', 'Číst', 'Návyk 4', 'Návyk 5', 'Návyk 6', 'Návyk 7', 'Návyk 8', 'Splněno (auto)'], ex_note2='Ukázka: supermarket'),
}
N = 1000  # data rows
F = 'Arial'
YEL = PatternFill('solid', fgColor='FFF4C2'); HEAD = PatternFill('solid', fgColor='23263A'); AUTO = PatternFill('solid', fgColor='F1EFEA')
thin = Side(style='thin', color='D9D4C7'); BOX = Border(bottom=thin)
MONEY = '#,##0.00;-#,##0.00;"-"'; PCT = '0%;-0%;"-"'

def hdr(ws, row, values, col=1):
    for i, v in enumerate(values):
        c = ws.cell(row=row, column=col + i, value=v)
        c.font = Font(name=F, bold=True, color='FFFFFF'); c.fill = HEAD; c.alignment = Alignment(vertical='center', wrap_text=True)

def chartfix(ch):
    ch.roundedCorners = False
    if ch.legend: ch.legend.overlay = False
    ch.x_axis.delete = False; ch.y_axis.delete = False

def build(lang):
    t = L[lang]; wb = Workbook()
    st = wb.active; st.title = t['start']
    st['A1'] = t['title']; st['A1'].font = Font(name=F, size=20, bold=True, color='EF6351')
    st['A3'] = t['how'][0]; st['A3'].font = Font(name=F, size=13, bold=True)
    for i, line in enumerate(t['how'][1:]):
        c = st.cell(row=4 + i, column=1, value=line); c.font = Font(name=F, size=11); c.alignment = Alignment(wrap_text=True, vertical='top')
        st.row_dimensions[4 + i].height = 32
    st['A11'] = t['legend']; st['A11'].fill = YEL; st['A11'].font = Font(name=F, bold=True)
    st.column_dimensions['A'].width = 110

    # Lists
    ls = wb.create_sheet(t['lists'])
    hdr(ls, 1, [t['l_cat']]); hdr(ls, 1, [t['l_bud']], col=3); hdr(ls, 1, [t['l_types']], col=5)
    for i in range(30):
        c = ls.cell(row=2 + i, column=1, value=t['cats'][i] if i < len(t['cats']) else None); c.fill = YEL; c.font = Font(name=F, color='0000FF')
    b = ls['C2']; b.value = 0; b.fill = YEL; b.number_format = MONEY; b.font = Font(name=F, color='0000FF')
    ls['C3'] = '0 = ' + ('no budget' if lang == 'en' else 'sem orçamento' if lang == 'pt' else 'bez rozpočtu'); ls['C3'].font = Font(name=F, italic=True, color='777777')
    ls['E2'] = t['types'][0]; ls['E3'] = t['types'][1]
    for r in (2, 3): ls.cell(row=r, column=5).font = Font(name=F)
    ls.column_dimensions['A'].width = 24; ls.column_dimensions['C'].width = 20; ls.column_dimensions['E'].width = 14

    # Expenses
    ex = wb.create_sheet(t['exp'], 1)
    hdr(ex, 1, t['h_exp']); ex.freeze_panes = 'A2'
    widths = [13, 12, 20, 34, 13, 14, 12, 13, 13]
    for i, w in enumerate(widths): ex.column_dimensions[chr(65 + i)].width = w
    LT = f"'{t['lists']}'" if ' ' in t['lists'] else t['lists']
    today = datetime.date.today()
    ex['A2'] = today; ex['B2'] = t['types'][0]; ex['C2'] = t['cats'][0]; ex['D2'] = t['ex_note2']; ex['E2'] = 42.5
    for r in range(2, N + 2):
        for col in 'ABCDEF':
            c = ex[f'{col}{r}']; c.font = Font(name=F, color='0000FF' if r == 2 else '000000')
        ex[f'A{r}'].number_format = 'yyyy-mm-dd'; ex[f'E{r}'].number_format = MONEY
        ex[f'G{r}'] = f'=IF(ISNUMBER(A{r}),YEAR(A{r})*100+MONTH(A{r}),"")'
        ex[f'H{r}'] = f'=IF(OR(E{r}="",B{r}={LT}!$E$3),0,ABS(E{r}))'
        ex[f'I{r}'] = f'=IF(AND(E{r}<>"",B{r}={LT}!$E$3),ABS(E{r}),0)'
        for col in 'GHI':
            c = ex[f'{col}{r}']; c.fill = AUTO; c.font = Font(name=F, color='555555')
        ex[f'H{r}'].number_format = MONEY; ex[f'I{r}'].number_format = MONEY
    ex['K2'] = t['ex_note']; ex['K2'].font = Font(name=F, italic=True, color='777777')
    for col in 'ABCDEF': ex[f'{col}1'].fill = PatternFill('solid', fgColor='EF6351')
    dv1 = DataValidation(type='list', formula1=f'={LT}!$E$2:$E$3', allow_blank=True); ex.add_data_validation(dv1); dv1.add(f'B2:B{N+1}')
    dv2 = DataValidation(type='list', formula1=f'={LT}!$A$2:$A$31', allow_blank=True); ex.add_data_validation(dv2); dv2.add(f'C2:C{N+1}')

    EX = f"'{t['exp']}'" if ' ' in t['exp'] else t['exp']
    # Habits
    hb = wb.create_sheet(t['hab'], 2)
    hdr(hb, 1, t['h_hab']); hb.freeze_panes = 'B2'
    for col in 'BCDEFGHI': hb[f'{col}1'].fill = PatternFill('solid', fgColor='2B8A87')
    hb.column_dimensions['A'].width = 13
    for i in range(1, 10): hb.column_dimensions[chr(65 + i)].width = 14
    start = today - datetime.timedelta(days=today.weekday())
    for k in range(N):
        r = 2 + k
        if k < 120: hb[f'A{r}'] = start + datetime.timedelta(days=k - 56)
        hb[f'A{r}'].number_format = 'yyyy-mm-dd'; hb[f'A{r}'].font = Font(name=F)
        hb[f'J{r}'] = f'=IF(A{r}="","",COUNT(B{r}:I{r}))'; hb[f'J{r}'].fill = AUTO; hb[f'J{r}'].font = Font(name=F, color='555555')
    hb.conditional_formatting.add(f'B2:I{N+1}', FormulaRule(formula=['B2=1'], fill=PatternFill('solid', fgColor='BFE3D9')))
    HB = f"'{t['hab']}'" if ' ' in t['hab'] else t['hab']

    # Summary
    sm = wb.create_sheet(t['summ'], 1)
    sm['A1'] = t['summ']; sm['A1'].font = Font(name=F, size=18, bold=True)
    sm['A2'] = t['year']; sm['B2'] = today.year; sm['A3'] = t['month']; sm['B3'] = today.month
    for c in ('B2', 'B3'): sm[c].fill = YEL; sm[c].font = Font(name=F, bold=True, color='0000FF')
    sm['C3'] = '=INDEX(A6:A17,B3)'; sm['C3'].font = Font(name=F, italic=True)
    for c in ('A2', 'A3'): sm[c].font = Font(name=F, bold=True)
    dvm = DataValidation(type='whole', operator='between', formula1='1', formula2='12'); sm.add_data_validation(dvm); dvm.add('B3')
    hdr(sm, 5, t['s_m'])
    for m in range(12):
        r = 6 + m
        sm[f'A{r}'] = t['months'][m]
        sm[f'B{r}'] = f'=SUMIFS({EX}!$H$2:$H${N+1},{EX}!$G$2:$G${N+1},$B$2*100+{m+1})'
        sm[f'C{r}'] = f'=SUMIFS({EX}!$I$2:$I${N+1},{EX}!$G$2:$G${N+1},$B$2*100+{m+1})'
        sm[f'D{r}'] = f'=C{r}-B{r}'
        sm[f'E{r}'] = f'=IF({LT}!$C$2>0,{LT}!$C$2-B{r},"")'
        for col in 'BCDE': sm[f'{col}{r}'].number_format = MONEY
    sm['A18'] = t['total']; sm['A18'].font = Font(name=F, bold=True)
    for col in 'BCD':
        sm[f'{col}18'] = f'=SUM({col}6:{col}17)'; sm[f'{col}18'].number_format = MONEY; sm[f'{col}18'].font = Font(name=F, bold=True); sm[f'{col}18'].border = Border(top=Side(style='thin'))
    hdr(sm, 21, t['s_c'])
    for i in range(30):
        r = 22 + i
        sm[f'A{r}'] = f'=IF({LT}!A{2+i}="","",{LT}!A{2+i})'
        sm[f'B{r}'] = f'=IF(A{r}="",0,SUMIFS({EX}!$H$2:$H${N+1},{EX}!$G$2:$G${N+1},$B$2*100+$B$3,{EX}!$C$2:$C${N+1},A{r}))'
        sm[f'C{r}'] = f'=IF(INDEX($B$6:$B$17,$B$3)=0,0,B{r}/INDEX($B$6:$B$17,$B$3))'
        sm[f'B{r}'].number_format = MONEY; sm[f'C{r}'].number_format = PCT
    hdr(sm, 55, t['s_h'])
    for i in range(8):
        r = 56 + i; col = chr(66 + i)
        sm[f'A{r}'] = f'={HB}!{col}1'
        rng = f'{HB}!${col}$2:${col}${N+1}'; dates = f'{HB}!$A$2:$A${N+1}'
        sm[f'B{r}'] = f'=COUNTIFS({dates},">="&(TODAY()-6),{dates},"<="&TODAY(),{rng},1)'
        sm[f'C{r}'] = f'=COUNTIFS({dates},">="&(TODAY()-29),{dates},"<="&TODAY(),{rng},1)'
        sm[f'D{r}'] = f'=C{r}/30'; sm[f'D{r}'].number_format = PCT
    for row in sm.iter_rows(min_row=6, max_row=63):
        for c in row:
            if c.font.name != F or not c.font.bold: c.font = Font(name=F, bold=c.font.bold, italic=c.font.italic, color=c.font.color)
    for col, w in zip('ABCDE', [22, 16, 16, 16, 18]): sm.column_dimensions[col].width = w

    c1 = BarChart(); c1.type = 'col'; c1.title = t['ch1']; c1.height = 7.5; c1.width = 17
    c1.add_data(Reference(sm, min_col=2, max_col=3, min_row=5, max_row=17), titles_from_data=True)
    c1.set_categories(Reference(sm, min_col=1, min_row=6, max_row=17)); chartfix(c1); c1.title.overlay = False
    c1.series[0].graphicalProperties.solidFill = 'EF6351'; c1.series[1].graphicalProperties.solidFill = '5AA469'
    sm.add_chart(c1, 'G2')
    c2 = BarChart(); c2.type = 'bar'; c2.title = t['ch2']; c2.height = 9; c2.width = 17; c2.legend = None
    c2.add_data(Reference(sm, min_col=2, min_row=21, max_row=32), titles_from_data=True)
    c2.set_categories(Reference(sm, min_col=1, min_row=22, max_row=32)); chartfix(c2); c2.title.overlay = False
    c2.series[0].graphicalProperties.solidFill = '2B8A87'; c2.y_axis.numFmt = '#,##0'
    sm.add_chart(c2, 'G20')
    c3 = BarChart(); c3.type = 'bar'; c3.title = t['ch3']; c3.height = 7.5; c3.width = 17; c3.legend = None
    c3.add_data(Reference(sm, min_col=4, min_row=55, max_row=63), titles_from_data=True)
    c3.set_categories(Reference(sm, min_col=1, min_row=56, max_row=63)); chartfix(c3); c3.title.overlay = False
    c3.series[0].graphicalProperties.solidFill = '9B6BCC'; c3.y_axis.numFmt = '0%'; c3.y_axis.scaling.min = 0; c3.y_axis.scaling.max = 1
    sm.add_chart(c3, 'G40')
    for ws in wb.worksheets:
        ws.sheet_view.showGridLines = ws.title not in (t['start'], t['summ'])
    wb.active = 1
    out = os.path.join(os.path.dirname(__file__), '..', 'templates', f'Daybook-Tables-{lang}.xlsx')
    wb.save(out); print(out)

for lg in L: build(lg)
