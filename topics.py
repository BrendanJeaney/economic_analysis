"""Topic catalog: what the Affordability and Labor pages measure, and how each measure is described.

role   policy   something a government or a bargaining system sets. Described, not judged (direction 0).
       outcome  how things turn out for people. + higher is better, - lower is better.
core   used to sort countries into types for that topic.
high / low   plain words for a type that stands out on this measure.
"""
A, L = "Affordability", "Labor laws & benefits"
X = "https://data-explorer.oecd.org/vis?df[ds]=dsDisseminateFinalDMZ&df[id]={}&df[ag]={}"
def _x(flow, agency): return X.format(flow.replace("@", "%40"), agency)
_TAX, _BEN, _SAE = "OECD, Taxing Wages", "OECD tax-benefit model (TaxBEN)", "OECD, Earnings database"
_HC, _PF = "https://webfs.oecd.org/els-com/Affordable_Housing_Database/", "https://webfs.oecd.org/els-com/Family_Database/"
_OW = "https://ourworldindata.org/grapher/"
_ncc, _tw = _x("DSD_TAXBEN_NCC@DF_NCC", "OECD.ELS.JAI"), _x("DSD_TAX_WAGES_COMP@DF_TW_COMP", "OECD.CTP.TPS")
_MODEL = "Worked out from tax and benefit rules for a typical family, not from a survey. Some countries are represented by one region or city."

def m(id, topic, label, role, dir, unit, high, low, source, url, desc, note="", core=False, unitLong=""):
    return dict(id=id, domain=topic, label=label, role=role, dir={"+": 1, "-": -1, "0": 0}[dir], unit=unit, unitLong=unitLong, high=high, low=low, source=source, url=url, desc=desc, note=note, core=core, flags=[])

MEASURES = [
m("a_net", A, "Take-home pay on a median wage", "outcome", "+", "$", "high take-home pay", "low take-home pay", _TAX, _tw, "Yearly pay left after income tax and social contributions for a single person earning the median wage, adjusted for local prices.", "Estimated by placing the median worker between the two wage levels the OECD models, 67% and 100% of the average wage. The history here is not adjusted for inflation, so it always climbs. The Over time tab shows pay after inflation.", core=True, unitLong="US dollars at equal purchasing power"),
m("a_rent", A, "Housing costs for renters", "outcome", "-", "%", "heavy rents", "light rents", "OECD Affordable Housing Database, HC1.2", _HC + "HC1-2-Housing-costs-over-income.xlsx", "Rent as a share of disposable income for the middle renting household. Includes social housing.", "Covers people already renting; new tenants often pay more. The United States, Chile and South Korea are measured against income before tax, so their true burden is higher.", True, "% of disposable income"),
m("a_ydh", A, "Home prices vs. incomes since 2015", "outcome", "-", "%", "home prices running ahead of incomes", "home prices lagging incomes", "OECD, Housing prices", _x("DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES", "OECD.ECO.MPD"), "How much the price-to-income ratio of homes has changed since 2015.", "This is a change, not a level. A country can be expensive and still show a fall, if it was even more expensive in 2015.", True, "% change since 2015"),
m("a_care", A, "Childcare costs for two earners", "outcome", "-", "%", "costly childcare", "cheap childcare", _BEN, _ncc, "Full-time center care for two children aged 2 and 3, after subsidies and tax breaks, for a couple earning 100% and 67% of the average wage.", _MODEL, True, "% of disposable income"),
m("a_food", A, "Share of spending that goes on food", "outcome", "-", "%", "food taking a big bite of budgets", "food taking a small share of budgets", "USDA via Our World in Data", _OW + "share-of-consumer-expenditure-spent-on-food", "Food bought to eat at home, as a share of all consumer spending. The share falls as countries get richer.", core=True, unitLong="% of consumer spending"),
m("a_util", A, "Share of spending on energy and water at home", "outcome", "-", "%", "heavy utility bills", "light utility bills", "OECD, Household spending by purpose", _x("DSD_NAMAIN10@DF_TABLE5A_T501", "OECD.SDD.NAD"), "Electricity, gas, heating, water and waste services, as a share of all household spending.", unitLong="% of household spending"),
m("a_trans", A, "Share of spending on transport", "outcome", "-", "%", "heavy transport costs", "light transport costs", "OECD, Household spending by purpose", _x("DSD_NAMAIN10@DF_TABLE5A_T501", "OECD.SDD.NAD"), "Cars, fuel, repairs and public transport, as a share of all household spending.", "Counts spending inside the country, including by visitors. A high share can also reflect choice, such as bigger cars.", unitLong="% of household spending"),
m("a_health", A, "Health costs vs. take-home pay", "outcome", "-", "%", "high health costs", "low health costs", "WHO via Our World in Data, OECD, KFF (US premiums) and Swissinfo (Swiss premiums)", _OW + "out-of-pocket-expenditure-per-capita-on-healthcare", "What the average person pays directly for health care, plus premiums workers must pay themselves, as a share of take-home pay on a median wage.", "Premiums are added for the United States (the average worker's share of an employer plan) and Switzerland (the compulsory premium). People in the United States who buy their own insurance often pay more. Elsewhere, care paid through taxes is already taken out of take-home pay, and voluntary insurance is not counted. The United States and Switzerland have no history here because the premium figures cover one year.", True, "% of take-home pay"),
m("a_oop", A, "Share of health spending paid out of pocket", "context", "0", "%", "a large share of health spending paid out of pocket", "a small share of health spending paid out of pocket", "WHO via Our World in Data", _OW + "share-of-out-of-pocket-expenditure-on-healthcare", "Share of all health spending that patients pay directly.", "This shows how care is paid for, not how much people pay. A small share of a very large bill can still be a lot of money, as in the United States.", False, "% of health spending"),
m("a_infl", A, "Price rises over five years", "outcome", "-", "%", "steep recent price rises", "mild recent price rises", "World Bank and IMF via Our World in Data", _OW + "inflation-of-consumer-prices", "Total rise in consumer prices over the latest five years, worked out from yearly inflation.", core=True, unitLong="% over five years"),
m("a_wage", A, "Real wage growth over ten years", "outcome", "+", "%", "fast wage growth", "slow wage growth", _SAE, _x("DSD_EARNINGS@AV_AN_WAGE", "OECD.ELS.SAE"), "Change in the median full-time wage over the latest ten years, after inflation.", "The OECD publishes average wages only. The median is worked out from how the minimum wage compares with both, or from Eurostat pay surveys where there is no minimum wage, so treat small gaps as ties.", core=True, unitLong="% over ten years"),
m("a_frag", A, "People with little to fall back on", "outcome", "-", "%", "thin savings", "solid savings", "OECD, Wealth distribution", _x("DSD_WEALTH@DF_WEALTH", "OECD.WISE.INE"), "People who are not poor by income but whose savings could not keep them above the poverty line for three months.", "Survey years differ by country.", unitLong="% of people"),
m("a_pov", A, "Relative poverty", "outcome", "-", "%", "more relative poverty", "less relative poverty", "OECD, Income distribution", _x("DSD_WISE_IDD@DF_IDD", "OECD.WISE.INE"), "People living on less than half of their own country's median income, after taxes and benefits.", unitLong="% of people"),
m("a_rhp", A, "Real home prices since 2015", "outcome", "-", "%", "fast-rising home prices", "slow-rising home prices", "OECD, Housing prices", _x("DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES", "OECD.ECO.MPD"), "Change in home prices since 2015 after inflation.", "Rising prices hurt buyers but help owners. This page takes the buyer's side.", unitLong="% change since 2015"),
m("a_price", A, "Overall price level", "context", "0", "", "high prices", "low prices", "OECD, Price levels", _x("DSD_PPP@DF_PPP_CPL", "OECD.SDD.TPS"), "How expensive consumer goods and services are. The OECD average is 100.", "Croatia is from 2023, because its published 2024 figure is wrong by the old kuna-euro exchange rate.", unitLong="OECD = 100"),
m("a_tax", A, "Tax taken from a working family", "policy", "0", "%", "high family taxes", "low family taxes", _TAX, _tw, "Income tax and social contributions minus cash benefits, for a couple with two children earning 100% and 67% of the average wage.", unitLong="% of gross pay"),
m("a_social", A, "Homes rented at subsidized rates", "policy", "0", "%", "plenty of social housing", "little social housing", "OECD Affordable Housing Database, HM1.3", _HC + "HM1-3-Housing-tenures.xlsx", "Households renting below market price, as a share of all households.", "Countries define subsidized rent differently. Some, such as the Netherlands, report most rentals as subsidized, and some do not report it separately.", unitLong="% of households"),
m("a_minc", A, "Safety net for someone with no income", "policy", "0", "%", "a strong minimum income", "a thin minimum income", _BEN, _x("DSD_TAXBEN_IA@DF_IA", "OECD.ELS.JAI"), "Income a jobless single person gets from minimum-income and housing benefits, compared with the country's median income.", _MODEL, unitLong="% of median income"),

m("l_epl", L, "Job protection, permanent staff", "policy", "0", "", "strong protection against dismissal", "easy dismissal", "OECD, Employment protection", _x("DSD_EPL@DF_EPL", "OECD.ELS.JAI"), "How strict the rules are for dismissing permanent staff, one at a time or in groups. 0 is loosest, 6 is strictest.", "Measures the law as written, not how it is enforced.", True, "0 to 6"),
m("l_temp", L, "Limits on temporary contracts", "policy", "0", "", "tight limits on temporary contracts", "loose rules on temporary contracts", "OECD, Employment protection", _x("DSD_EPL@DF_EPL", "OECD.ELS.JAI"), "How strictly the law limits fixed-term and agency work. 0 is loosest, 6 is strictest.", "", True, "0 to 6"),
m("l_cbc", L, "Workers covered by union agreements", "policy", "0", "%", "wide coverage by union agreements", "pay mostly set by employers", "OECD/AIAS ICTWSS", _x("DSD_TUD_CBC@DF_CBC", "OECD.ELS.SAE"), "Employees whose pay and conditions are set by a collective agreement, whether or not they belong to a union.", "", True, "% of employees"),
m("l_tud", L, "Union membership", "policy", "0", "%", "high union membership", "low union membership", "OECD/AIAS ICTWSS", _x("DSD_TUD_CBC@DF_TUD", "OECD.ELS.SAE"), "Employees who belong to a trade union.", "", True, "% of employees"),
m("l_nrr2", L, "Income kept early in unemployment", "policy", "0", "%", "generous early jobless benefits", "modest early jobless benefits", _BEN, _x("DSD_TAXBEN_NRR@DF_NRR", "OECD.ELS.JAI"), "Share of previous take-home income kept in month 2 of unemployment, for a single person who earned the median wage.", _MODEL + " Estimated by placing the median worker between the two wage levels the OECD models, 67% and 100% of the average wage.", True, "% of previous net income"),
m("l_nrr13", L, "Income kept after a year unemployed", "policy", "0", "%", "long-lasting jobless benefits", "short-lived jobless benefits", _BEN, _x("DSD_TAXBEN_NRR@DF_NRR", "OECD.ELS.JAI"), "Share of previous take-home income kept in month 13 of unemployment, for a single person who earned the median wage. Includes minimum-income and housing benefits.", _MODEL + " Estimated by placing the median worker between the two wage levels the OECD models, 67% and 100% of the average wage.", True, "% of previous net income"),
m("l_mat", L, "Paid leave for mothers", "policy", "0", "weeks", "long paid leave for mothers", "short or low-paid leave for mothers", "OECD Family Database, PF2.1", _PF + "PF2_1_Parental_leave_systems.xlsx", "Paid maternity, parental and home-care leave a mother can take, counted as weeks at full pay. 40 weeks at half pay count as 20.", "The United States has no national paid leave; some states do.", True, "weeks at full pay"),
m("l_pat", L, "Paid leave reserved for fathers", "policy", "0", "weeks", "substantial leave reserved for fathers", "little leave reserved for fathers", "OECD Family Database, PF2.1", _PF + "PF2_1_Parental_leave_systems.xlsx", "Paid leave that only fathers can use, counted as weeks at full pay.", "In some countries, such as Japan and South Korea, fathers have a long entitlement that many do not use.", True, "weeks at full pay"),
m("l_min", L, "Minimum wage", "policy", "0", "%", "a high minimum wage", "a low minimum wage", _SAE, _x("DSD_EARNINGS@MIN2AVE", "OECD.ELS.SAE"), "The minimum wage as a share of the median full-time wage.", "Countries without a national minimum wage, such as Denmark, Sweden, Italy and Switzerland, have no figure here. Most of them set wage floors through union agreements.", unitLong="% of median wage"),
m("l_wage", L, "Median wage", "outcome", "+", "$", "high wages", "low wages", _SAE, _x("DSD_EARNINGS@AV_AN_WAGE", "OECD.ELS.SAE"), "Yearly full-time wage of the worker in the middle, before tax, after inflation and adjusted for local prices.", "The OECD publishes average wages only. The median is worked out from how the minimum wage compares with both, or from Eurostat pay surveys where there is no minimum wage, so treat small gaps as ties.", unitLong="US dollars at equal purchasing power"),
m("l_gwg", L, "Gender pay gap", "outcome", "-", "%", "a wide gender pay gap", "a narrow gender pay gap", _SAE, _x("DSD_EARNINGS@GENDER_WAGE_GAP", "OECD.ELS.SAE"), "How much less the middle woman earns than the middle man, among full-time employees.", "Not adjusted for job, sector or experience.", unitLong="% of men's median pay"),
m("l_low", L, "Gap between middle and low earners", "outcome", "-", "times", "a wide gap below the middle", "low earners close to the middle", _SAE, _x("DSD_EARNINGS@DEC_I", "OECD.ELS.SAE"), "How many times more the middle earner makes than someone in the bottom tenth.", unitLong="ratio"),

# Two outcomes that Our World in Data does not cover. Figures are in data/extra_outcomes.csv.
m("x_mobility", "Economy & inequality", "Link between fathers' and sons' earnings", "outcome", "-", "", "background matters a lot", "background matters little", "World Bank, Global Database on Intergenerational Income Mobility", "https://datacatalog.worldbank.org/search/dataset/0066878/global_database_on_intergenerational_income_mobility", "How strongly a son's earnings follow his father's. At 0.14 a father's earnings make little difference. At 0.61, a father earning 10% more goes with a son earning about 6% more.", "Covers fathers and sons only. Most figures are estimates, and those for the Netherlands, New Zealand and Singapore come from separate studies, so small gaps mean little. The sons were already adults, so it says little about children growing up today.", unitLong="0 = no link"),
m("x_unmet", "Health", "Went without needed medical care", "outcome", "-", "%", "many going without care", "few going without care", "Eurostat, and OECD for Canada", "https://ec.europa.eu/eurostat/databrowser/view/hlth_silc_08/default/table?lang=en", "People aged 16 and over who needed medical care in the past year but went without because of cost, distance or waiting time.", "People report this themselves, so expectations and question wording affect it. No matching figure exists for nine countries, including the United States, Japan and Australia.", unitLong="% of people"),
m("x_haq", "Health", "Healthcare Access and Quality Index", "outcome", "+", "", "good care", "weaker care", "IHME, Global Burden of Disease 2019", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9666426/", "How well a country prevents deaths that good care should prevent, from 0 to 100.", "Does not look at cost or waiting. In the countries that have both, it hardly agrees with the survey on going without care.", unitLong="0 to 100"),
]

# Outcomes on the Ranking pages: name, what it covers, measures. Measures that rank countries almost alike count once.
def o(name, about, ids, note="", backup=False): return dict(name=name, about=about, ids=ids.split(), note=note, backup=backup)
RANK = {
"National": [
o("Long, healthy life", "How long people live and stay healthy, plus deaths of young children, deaths in childbirth, and deaths from heart disease and cancer.", "life_exp healthy_life child_mort maternal cvd cancer"),
o("Getting health care", "How many people went without medical care they needed because of cost, waiting time or distance.", "x_unmet x_haq", "Most countries are scored on the survey figure. The nine without one are scored on the backup index, which measures something different, so compare them with care.", True),
o("Mental health & addiction", "Anxiety and depression, suicide, and the harm and deaths caused by drugs and alcohol.", "anx_dep suicide drug_disorder drug_death alcohol_death"),
o("Safety", "The homicide rate.", "homicide"),
o("Clean surroundings", "Air pollution, safe drinking water and sanitation, and the deaths caused by dirty air and water.", "pm25 air_death water_safe sanitation_safe sanitation_death"),
o("Living standards", "Median income: what a person in the middle lives on per day.", "median_income"),
o("Income equality", "How evenly income is spread, and how much goes to the richest 1%.", "gini top1"),
o("Social mobility", "How much a son's earnings depend on what his father earned. A weaker link counts as better.", "x_mobility"),
o("Work & free time", "Unemployment, young people not in work or school, and hours worked per year. Fewer hours count as better.", "unemployment neet hours"),
o("Learning", "How well students do on international tests.", "learning"),
o("Life satisfaction", "How people rate their own lives, and how many say they are happy.", "life_sat happy"),
o("Trust", "How many people trust each other, the government, the courts, the police and journalists.", "trust_people trust_journalists trust_gov trust_courts trust_police"),
o("Rights & freedom", "Human rights, free and fair democracy, and equal legal rights for LGBT+ people.", "human_rights lib_dem lgbt"),
o("Gender equality", "Gaps between women and men in health, education, work and income, and women's political power.", "gii gdi women_power")],
A: [
o("Pay", "Take-home pay on a median wage, and how much the median wage has grown in ten years.", "a_net a_wage"),
o("Housing", "What renters pay, and whether home prices have run ahead of incomes and inflation.", "a_rent a_ydh a_rhp"),
o("Childcare", "Full-time care for two small children, after subsidies.", "a_care"),
o("Everyday bills", "How much of all spending goes on food, energy, water and transport.", "a_food a_util a_trans", "These shares fall as countries get richer."),
o("Health costs", "What people pay directly for care, plus their own premiums, compared with take-home pay on a median wage.", "a_health", "Premiums are added for the United States and Switzerland. Elsewhere most care is paid through taxes, which are already taken out of take-home pay."),
o("Rising prices", "How much prices have gone up in five years.", "a_infl"),
o("Room to breathe", "How many people are poor, or could not get by for three months on their savings.", "a_pov a_frag")],
L: [
o("Pay", "The median full-time wage, adjusted for local prices.", "l_wage"),
o("Even pay", "How far low earners are behind the middle, and women behind men.", "l_low l_gwg"),
o("Finding work", "Unemployment, people in work, women in work, and young people not in work or school.", "unemployment employment female_emp neet"),
o("Free time", "Hours worked per year. Fewer hours count as better.", "hours"),
o("Avoiding poverty", "People living on less than half their country's median income.", "a_pov"),
o("Productivity", "What an hour of work produces.", "productivity"),
o("Life satisfaction", "How people rate their own lives.", "life_sat")]}

# What the Prices page compares: price-level code, label, matching consumer-price code for the trend (None = no such series)
PRICES = [("E011", "Everything households buy", "_T"), ("A0104", "Housing, energy and water", "CP04"), (None, "Rent", "CP041"), (None, "Electricity, gas and heating", "CP045"), ("A010101", "Food", "CP01"), ("A0111", "Eating out and hotels", "CP11"), ("A010201", "Alcohol", None),
          ("A010701", "Cars and other vehicles", None), ("A0107", "Transport overall", "CP07"), (None, "Fuel for cars", "CP0722"), ("A0109", "Entertainment and culture", "CP09"), ("A0108", "Phones, internet and media", "CP08"), ("A0103", "Clothes and shoes", "CP03"),
          ("A0105", "Furniture and appliances", "CP05"), ("A0106", "Health", "CP06"), ("A0110", "Education", "CP10")]

READY = [A, L]         # topics that have a page
TYPES = {A: 4, L: 4}         # number of country types shown first, where the clearest split is too coarse to be useful

# Health premiums that workers pay themselves and that neither tax nor out-of-pocket data include, per year in local currency
PREMIUMS = {
"United States": dict(single=1440, couple=6850, parent=6850, text="US figures add the average worker's share of an employer plan in 2025", url="https://www.kff.org/health-costs/report/2025-employer-health-benefits-survey/"),
"Switzerland": dict(single=12 * 449.2, couple=24 * (449.2 + 117.9), parent=12 * (449.2 + 2 * 117.9), text="Swiss figures add the average compulsory premium for 2025", url="https://swissinfo.ch/eng/various/health-insurance-premiums-to-rise-by-an-average-of-six-percent-in-2025/87624682"),
}

# Extra outcomes and policies that already exist in catalog.py and matter for a topic page
OUTCOMES = {A: "a_net a_rent a_ydh a_care a_food a_util a_trans a_health a_infl a_wage a_frag a_pov".split(),
            L: "l_wage l_low l_gwg a_pov unemployment employment female_emp hours neet productivity life_sat".split()}
POLICIES = {A: "a_tax a_social a_minc social_spend health_gdp a_oop a_price".split(),
            L: "l_epl l_temp l_cbc l_tud l_nrr2 l_nrr13 l_mat l_pat l_min".split()}

# Existing measures that describe what governments choose. Everything with a better direction is an outcome, the rest is context.
POLICY_IDS = "health_gdp health_pc gov_spend social_spend tax top_tax edu_gdp edu_gov edu_primary military days_off unemp_benefit protected_land rd_gdp aid lgbt uhc".split()

# The few measures each topic sends to the Overall page. Topics get equal weight.
OVERALL = {"Life in general": "life_exp life_sat gini trust_gov".split(), A: "a_net a_rent a_care a_health".split(), L: "l_epl l_cbc l_nrr13 l_mat".split()}
# Wording for existing measures used on the Overall page
WORDS = {"life_exp": ("long lives", "shorter lives"), "life_sat": ("high life satisfaction", "low life satisfaction"), "gini": ("wide income gaps", "narrow income gaps"), "trust_gov": ("high trust in government", "low trust in government")}

# Who to learn from: weak spots to look for, and the policies or conditions worth comparing for each
LEARN = {
"a_net": "a_tax l_min l_cbc edu_gdp rd_gdp", "a_rent": "a_social a_minc social_spend l_min", "a_care": "a_tax l_mat l_pat social_spend edu_gdp", "a_health": "a_oop health_gdp health_pc social_spend",
"a_wage": "l_cbc l_min l_epl edu_gdp rd_gdp", "a_frag": "a_minc a_tax a_social social_spend", "a_pov": "a_minc social_spend l_min l_cbc l_nrr13 a_tax",
"l_gwg": "l_pat l_mat a_care l_cbc l_min", "l_low": "l_min l_cbc l_tud l_epl", "unemployment": "l_epl l_temp l_nrr2 l_nrr13 l_cbc a_tax", "female_emp": "a_care l_pat l_mat a_tax", "neet": "edu_gdp l_temp l_epl l_min",
"hours": "l_cbc l_tud a_tax", "productivity": "rd_gdp edu_gdp l_epl l_cbc", "gini": "social_spend a_minc l_cbc l_min", "life_exp": "health_gdp a_oop smoking obese_adult alcohol",
"child_mort": "health_gdp a_oop doctors nurses", "obese_adult": "calories hours health_gdp", "suicide": "alcohol health_gdp social_spend", "homicide": "gini social_spend a_pov", "learning": "edu_gdp edu_gov edu_primary",
"co2_pc": "elec_renew fossil_share", "life_sat": "social_spend hours a_minc trust_gov", "trust_gov": "corruption social_spend gini"}

# Policies with yearly history. step = smallest one-year change that counts as a reform.
HISTORY = {
"h_epl": dict(label="Job protection, permanent staff", unit="", unitLong="0 to 6", step=.15, m="l_epl", more="Stricter", less="Looser"),
"h_temp": dict(label="Limits on temporary contracts", unit="", unitLong="0 to 6", step=.2, m="l_temp", more="Stricter", less="Looser"),
"h_min": dict(label="Minimum wage compared with the median", unit="%", unitLong="% of median wage", step=3, m="l_min", more="Higher", less="Lower"),
"h_mat": dict(label="Paid leave open to mothers", unit="weeks", unitLong="weeks, at any pay rate", step=2, m="l_mat", more="Longer", less="Shorter"),
"h_pat": dict(label="Paid leave reserved for fathers", unit="weeks", unitLong="weeks, at any pay rate", step=1, m="l_pat", more="Longer", less="Shorter"),
"h_nrr13": dict(label="Income kept after a year unemployed", unit="%", unitLong="% of previous net income", step=5, m="l_nrr13", more="More generous", less="Less generous"),
}
HISTORY_OUTCOMES = "unemployment employment female_emp hours neet productivity l_gwg l_low l_wage a_pov a_care gini fertility life_sat".split()

# Reforms with a source. policy = the line in HISTORY it belongs to, look = the outcome it was most likely to move.
REFORMS = [
dict(c="Germany", y=2015, policy="h_min", look="l_low", text="First national minimum wage, set at €8.50 an hour from 1 January 2015.", url="https://www.bmas.de/EN/Labour/Minimum-Wage/the-minimum-wage-questions-and-answers.html"),
dict(c="United Kingdom", y=2016, policy="h_min", look="l_low", text="National Living Wage starts at £7.20 an hour in April 2016.", url="https://www.gov.uk/government/publications/national-living-wage-nlw/national-living-wage-nlw"),
dict(c="Greece", y=2012, policy="h_min", look="unemployment", text="Minimum wage cut by 22% in February 2012 during the debt crisis.", url="https://www.eurofound.europa.eu/en/publications/all/troika-approves-new-set-changes-jobs-and-pay"),
dict(c="Spain", y=2017, policy="h_pat", look="l_gwg", text="Paternity leave grows in steps from 2017, reaching 16 weeks in 2021.", url="https://www.oecd.org/en/publications/paid-leave-for-fathers_07442bed-en/full-report.html"),
dict(c="Spain", y=2022, policy="h_temp", look="unemployment", text="Labor reform restricts temporary contracts, in full effect from March 2022.", url="https://insightplus.bakermckenzie.com/bm/employment-compensation/spain-royal-decree-law-322021-of-28-december-2021"),
dict(c="South Korea", y=2018, policy="", look="hours", text="Working week capped at 52 hours from July 2018, phased in until 2021.", url="https://global.lockton.com/us/en/news-insights/south-korea-amends-the-labor-standards-act"),
dict(c="Poland", y=2016, policy="", look="a_pov", text="Family 500+ child benefit starts in April 2016 and covers every child from July 2019.", url="https://www.gov.pl/web/family/launching-the-family-500-programme-in-april-2016"),
dict(c="Japan", y=2019, policy="", look="female_emp", text="Preschool becomes free for ages 3 to 5 in 2019.", url="https://www.kcl.ac.uk/news/the-global-picture-what-can-we-learn-from-childcare-systems-from-around-the-world"),
dict(c="Canada", y=2021, policy="", look="female_emp", text="Federal deals with provinces aim for $10-a-day childcare from 2021.", url="https://www.canada.ca/en/employment-social-development/programs/early-learning-child-care/progress-impact.html"),
dict(c="Chile", y=2024, policy="", look="hours", text="Working week cut from 45 to 44 hours in April 2024, on the way to 40 by 2028.", url="https://knowledge.dlapiper.com/dlapiperknowledge/globalemploymentlatestdevelopments/2025/chiles-40-hour-work-week-law-now-in-effect-key-considerations-for-employers"),
]
