"""Maps every line of interesting_measures.txt to an Our World in Data chart.

A column of * picks the largest column (categorical), + sums the columns, and a blank takes the first.

Row: id | label | chart (slug, plus ?query for multi-view charts) | column regex | direction | flags
  direction  + higher is generally better, - lower is generally better, 0 no clear direction.
             This is a value judgement. Edit it here if you disagree.
  flags      total  raw count driven by country size: shown, but not correlated or clustered
             dup    near-duplicate of another measure: correlated, but not used for clustering
             weak   not comparable enough between countries to correlate or cluster
             cat    categorical value        world  only exists as a global series
"""

COUNTRIES = """Australia Austria Belgium Canada Chile Croatia Cyprus Czechia Denmark Estonia Finland France
Germany Greece Hungary Iceland Ireland Israel Italy Japan Latvia Lithuania Luxembourg Malta Netherlands
New_Zealand Norway Poland Portugal Singapore Slovakia Slovenia South_Korea Spain Sweden Switzerland Taiwan
United_Kingdom United_States""".replace("_", "~").split()
COUNTRIES = [c.replace("~", " ") for c in COUNTRIES]

_E = "energy-mix?metric=%s&source=%s"
_L = "electricity-mix?frequency=annual&metric=%s&source=%s"
_S = "education-spending?level=%s&spending_type=%s"

CATALOG = {
"Population": """
population | Population | population | | 0 | total
pop_growth | Population growth rate | population-and-demography?age=all&indicator=growth_rate&sex=all&variant=estimates | | 0 |
life_exp | Life expectancy | life-expectancy | | + |
fertility | Fertility rate | children-per-woman-un | | 0 |
child_mort | Child mortality rate | child-mortality-igme | | - |
city | Share living in cities | share-of-population-living-in-cities-towns-and-villages | urban_centre.*estimates | 0 |
town | Share living in towns & suburbs | share-of-population-living-in-cities-towns-and-villages | urban_cluster.*estimates | 0 |
rural | Share living in rural areas | share-of-population-living-in-cities-towns-and-villages | rural.*estimates | 0 | dup
emigrants | Share of natives living in another country | migrant-populations?metric=emigrants&unit=share | | 0 |
net_migration | Net migration rate | net-migration-metrics?metric=net_migration_rate | | 0 |
foreign_born | Share of population born in another country | migrant-stock-share | | 0 |
""",
"Health": """
top_cause | Leading cause of death | share-of-deaths-from-major-causes | * | 0 | cat
healthy_life | Healthy life expectancy | healthy-life-expectancy-at-birth | | + |
anx_dep | Lifetime anxiety or depression (self-reported) | share-who-report-lifetime-anxiety-or-depression | | - |
drug_disorder | Disease burden from drug use disorders | rate-of-disease-burden-from-drug-use-disorders-who | | - |
suicide | Suicide rate | death-rate-from-suicides-gho | | - |
suicide_share | Share of deaths from suicide | number-of-deaths-from-suicide-ghe / number-of-deaths-who | | - | dup
cvd | Death rate from cardiovascular diseases | death-rate-from-cardiovascular-disease-age-standardized-ghe | | - |
cancer | Death rate from cancer | cancer-death-rate-who-mdb | | - |
top_cancer_m | Leading cancer death, men | leading-cancer-types-causing-death-in-men | | 0 | cat
top_cancer_f | Leading cancer death, women | leading-cancer-types-causing-death-in-women | | 0 | cat
maternal | Maternal mortality ratio | maternal-mortality-ratio-who-gho | | - |
nurses | Nurses and midwives per 1,000 | nurses-and-midwives-per-1000-people | | + |
doctors | Medical doctors per 1,000 | physicians-per-1000-people | | + |
pm25 | Exposure to outdoor air pollution (PM2.5) | average-exposure-pm25-pollution | | - |
air_death | Death rate from air pollution | death-rate-household-and-ambient-air-pollution | | - |
indoor_air_death | Death rate from indoor air pollution | death-rate-household-air-pollution | | - |
lead_blood | Mean blood lead in children | lead-concentrations-blood-children | | - |
alcohol | Alcohol consumption per person | total-alcohol-consumption-per-capita-litres-of-pure-alcohol | | - |
drank | Share of adults who drank in last year | share-of-adults-who-drank-alcohol-in-last-year | | 0 |
alcohol_death | Death rate from alcohol use disorders | death-rates-from-alcohol-use-disorders-ghe | | - |
opioid_death | Opioid use disorder death rate | death-rate-from-opioid-use-who | | - | dup
drug_death | Drug use disorder death rate | death-rates-from-drug-use-disorders-who | | - |
obese_adult | Adults overweight or obese | adult-obesity?age=age_standardized&metric=overweight&sex=all_adults | | - |
obese_child | Children and teens overweight or obese | child-adolescent-obesity | | - |
smoking | Adults who use tobacco | share-of-adults-who-smoke | | - |
health_gdp | Healthcare spending, share of GDP | total-healthcare-expenditure-gdp | | 0 |
health_pc | Health spending per person | annual-healthcare-expenditure-per-capita | | 0 |
uhc | Universal health coverage index | universal-health-coverage-index | | + |
undernourished | Share undernourished | prevalence-of-undernourishment | | - |
stunting | Share of children stunted | share-of-children-younger-than-5-who-suffer-from-stunting | | - |
calories | Daily calorie supply per person | daily-per-capita-caloric-supply | | 0 |
""",
"Energy & environment": f"""
co2_pc | CO2 emissions per person | co-emissions-per-capita | | - |
co2_total | Annual CO2 emissions | annual-co2-emissions-per-country | | - | total
montreal | In the Montreal Protocol | countries-to-montreal-protocol-and-vienna-convention | | 0 | cat
energy_pc | Primary energy use per person | {_E%('per_capita','total')} | | 0 |
energy_fossil_pc | Fossil energy per person | {_E%('per_capita','fossil_fuels')} | | - | dup
energy_renew_pc | Renewable energy per person | {_E%('per_capita','renewables')} | | + |
energy_nuclear_pc | Nuclear energy per person | {_E%('per_capita','nuclear')} | | 0 |
fossil_share | Fossil share of primary energy | {_E%('share','fossil_fuels')} | | - |
elec_source | Top electricity source | {_L%('by_source','total')} | * | 0 | cat
elec_access | Access to electricity | share-of-the-population-with-access-to-electricity | | + |
elec_nuclear | Electricity generated from nuclear | {_L%('generation','nuclear')} | | 0 | total
elec_renew | Renewable share of electricity | {_L%('share_of_generation','renewables')} | | + |
disaster_death | Death rate from natural disasters (decadal) | natural-disasters-deaths?metric=per_capita&timespan=decadal&type=all_disasters_excluding_extreme_temperature | all_d | - |
protected_land | Protected share of land | terrestrial-protected-areas | | + |
farmland | Agricultural share of land | share-of-land-area-used-for-agriculture | | 0 |
water_stress | Freshwater withdrawals vs internal resources | freshwater-withdrawals-as-a-share-of-internal-resources | | - |
water_pc | Water withdrawals per person | water-withdrawals-per-capita | | - |
forest_change | Annual change in forest area (%) | forest-area-net-change-rate | | + |
plastic_mis | Mismanaged plastic waste per person | mismanaged-plastic-waste-per-capita | | - |
plastic_fate | Share of plastic waste recycled | share-plastic-fate | recycled | + | world
water_safe | Safely managed drinking water | drinking-water?metric=share_of_population&residence=total&service_level=safely_managed | | + |
sanitation_death | Death rate from unsafe water & sanitation | mortality-rate-attributable-to-wash | | - |
sanitation_safe | Safely managed sanitation | sanitation?metric=share_of_population&residence=total&service_level=safely_managed | | + |
""",
"Economy & inequality": """
poverty | Extreme poverty | poverty?indicator=headcount_ratio&poverty_line=_300&survey_comparability=no_spells | | - |
median_income | Median income per day | incomes-across-distribution-wb?decile=nan&indicator=median&period=day&survey_comparability=no_spells | | + |
gdp_pc | GDP per capita | gdp-per-capita-worldbank | | + |
gini | Gini coefficient | gini-coefficient-wb | | - |
top1 | Income share of richest 1% (before tax) | incomes-of-the-richest?quantile=richest_1pct&welfare_type=before_tax | | - |
aid | Foreign aid given, share of income | foreign-aid-given-as-a-share-of-national-income | | + |
trade | Trade as a share of GDP | trade-as-share-of-gdp | | 0 |
tourists | Tourist arrivals from abroad | international-tourist-trips | | 0 | total
tourists_pc | Tourist arrivals per 1,000 people | international-tourist-trips-per-1000-people | | 0 |
tourism_gdp | Tourism contribution to GDP | tourism-gdp-proportion-of-total-gdp | | 0 |
""",
"Government & public spending": f"""
gov_spend | Government spending, share of GDP | historical-gov-spending-gdp | | 0 |
social_spend | Public social spending, share of GDP | social-spending-oecd-longrun | | 0 |
tax | Tax revenue, share of GDP | tax-revenues-as-a-share-of-gdp-unu-wider | | 0 |
top_tax | Top marginal income tax rate | maximum-marginal-tax-rates-on-individual-income | | 0 |
edu_gdp | Education spending, share of GDP | {_S%('all','gdp_share')} | | 0 |
edu_gov | Education, share of government spending | {_S%('all','total_government')} | | 0 | dup
edu_primary | Primary education spending, share of GDP | {_S%('primary','gdp_share')} | | 0 | dup
military | Military spending, share of GDP | military-spending-as-a-share-of-gdp-sipri | | 0 |
warheads | Nuclear warhead stockpile | nuclear-warhead-stockpiles-lines | | 0 | total
territory | Territory controlled by government | percentage-of-territory-controlled-by-government | | + |
bribery | Asked for or paid a bribe | bribery-prevalence-un | | - |
corruption | Political corruption index | political-corruption-index | | - |
impartial | Rigorous & impartial administration | rigorous-and-impartial-public-administration-score | | + |
""",
"Work": """
lfp | Labor force participation | labor-participation-rate | | + |
unemployment | Unemployment rate | unemployment-rate | | - |
employment | Employment rate | employment-to-population-ratio | | + | dup
agri_jobs | Jobs in agriculture | share-employment-agriculture-industry-services | agr | 0 |
industry_jobs | Jobs in industry | share-employment-agriculture-industry-services | ind | 0 |
service_jobs | Jobs in services | share-employment-agriculture-industry-services | srv | 0 | dup
female_lfp | Female labor force participation | female-labor-force-participation-rates | | + |
female_emp | Female employment rate | female-employment-to-population-ratio | | + | dup
hours | Annual working hours per worker | annual-working-hours-per-worker | | - |
productivity | Output per hour worked | labor-productivity-per-hour-pennworldtable | | + |
days_off | Vacation and holiday days | days-of-vacation-and-holidays | | + |
neet | Youth not in work or education | youth-not-in-education-employment-training | | - |
unemp_benefit | Adequacy of unemployment benefits | adequacy-of-unemployment-benefits | | + |
""",
"Education & innovation": """
learning | Average learning outcomes | average-learning-outcomes-by-total-education-expenditure-per-capita | learn|harmon|hlo|score | + |
literacy | Adult literacy rate | literacy?age_group=adult&sex=both | | + |
literacy_long | Literacy rate (long-run) | cross-country-literacy-rates | | + | dup
researchers | R&D researchers per million | researchers-in-rd-per-million-people | | + |
rd_gdp | R&D spending, share of GDP | research-spending-gdp | | + |
patents | Patent applications per million | patent-applications-per-million | | + |
papers | Scientific articles per million | scientific-publications-per-million | | + |
internet | Share using the internet | share-of-individuals-using-the-internet | | + |
new_books | New book titles per million | new-books-per-million | | + |
books_read | Book consumption per person | annual-per-capita-consumption-books | | + |
ev_sales | Electric share of new cars | electric-car-sales-share | | + |
ev_stock | Electric share of cars in use | share-car-stocks-electric | | + | dup
genome | Cost of sequencing a human genome | cost-of-sequencing-a-full-human-genome | | - | world
trials | Number of clinical trials | number-of-clinical-trials | | + | total
""",
"Community & wellbeing": """
homeless | Homelessness rate (one-night count) | homelessness-rate-point-in-time-count | + | - | weak
homeless_n | People reported homeless | reported-number-of-people-experiencing-homelessness | | - | total
marriage | Marriage rate | marriage-rate-per-1000-inhabitants | | 0 |
divorce | Divorce rate | divorces-per-1000-people | | 0 |
marriage_age | Average age of women at marriage | age-at-marriage-women | | 0 |
one_person | One-person households | one-person-households | | 0 |
family_imp | Family is "very important" | how-important-family-is-to-people-in-life | very_important | 0 |
religion_imp | Religion is "very important" | how-important-religion-is-in-your-life | very_important | 0 |
trust_people | Most people can be trusted | share-agreeing-most-people-can-be-trusted-vs-gdp-per-capita | trust | + |
trust_journalists | Trust journalists | share-people-trust-journalists-country | | + |
trust_gov | Trust the national government | share-who-trust-government | | + |
trust_courts | Trust the courts | trust-state-institutions-wvs | justice | + |
trust_police | Trust the police | trust-state-institutions-wvs | police | + |
life_sat | Self-reported life satisfaction | happiness-cantril-ladder | | + |
happy | Say they are happy | share-of-people-who-say-they-are-happy | | + |
hdi | Human Development Index | human-development-index | | + | dup
ahdi | Augmented HDI | augmented-human-development-index | | + | dup
ihdi | Inequality-adjusted HDI | inequality-adjusted-human-development-index | | + |
""",
"Rights, democracy & safety": """
gii | Gender Inequality Index | gender-inequality-index-from-the-human-development-report | | - |
gdi | Gender Development Index | gender-development-index | | + |
human_rights | Human Rights Index | human-rights-index-vdem | | + |
expression | Freedom of Expression Index | freedom-of-expression-index | | + | dup
lib_dem | Liberal Democracy Index | liberal-democracy-index | | + |
elec_dem | Electoral Democracy Index | electoral-democracy-index | | + | dup
women_power | Women's Political Empowerment Index | women-political-empowerment-index | | + |
lgbt | LGBT+ Legal Equality Index | lgbt-legal-equality-index | | + |
child_labor | Children engaged in labor | children-aged-5-17-engaged-in-labor | | - |
child_homicide | Child homicide rate | child-homicide-rate-per-100000 | | - |
homicide | Homicide rate | homicide-rate-unodc | | - |
""",
}

# Shown in the app beside the measure.
NOTES = {
"healthy_life": "Stands in for the disease-burden (DALY) chart, whose data OWID is not allowed to redistribute.",
"drug_disorder": "WHO disease-burden rate. Stands in for the prevalence chart, whose data OWID is not allowed to redistribute.",
"suicide_share": "Calculated here as WHO suicides divided by WHO total deaths.",
"air_death": "WHO figure, replacing an IHME chart that cannot be downloaded.",
"indoor_air_death": "WHO figure, replacing an IHME chart that cannot be downloaded.",
"smoking": "Stands in for the death rate from smoking, whose data OWID is not allowed to redistribute.",
"sanitation_death": "WHO figure for water, sanitation and hygiene, replacing an IHME chart that cannot be downloaded.",
"disaster_death": "Excludes extreme temperatures, so heatwave deaths are not counted.",
"homeless": "Countries define homelessness differently. Some count only rough sleepers and shelters, others include people in temporary housing. Rank with great care.",
"homeless_n": "Countries define homelessness differently.",
"anx_dep": "Self-reported, so willingness to disclose affects it as well as illness.",
"gdp_pc": "Inflated in Ireland and Luxembourg by multinational profits and cross-border workers.",
"tourists_pc": "The latest year differs by country. Some latest figures are from 2021, when travel was still depressed by the pandemic.",
"tourists": "The latest year differs by country. Some latest figures are from 2021, when travel was still depressed by the pandemic.",
"divorce": "Latest year differs by country, from 2016 onwards.",
"plastic_fate": "OWID publishes this for world regions, not for individual countries (the US is the exception).",
}
UNAVAILABLE = {
"Death rate from secondhand smoke": "OWID is not allowed to redistribute the IHME data.",
"Democracy (EIU index)": "Not redistributable. The V-Dem liberal and electoral democracy indices cover it.",
}
# Measures built from one another. Their correlations are true by construction, so the app can hide them.
FAMILIES = [
 "hdi ahdi ihdi life_exp healthy_life gdp_pc gdi", "gii maternal female_lfp", "city town rural", "agri_jobs industry_jobs service_jobs",
 "life_exp healthy_life child_mort", "lfp employment unemployment female_lfp female_emp neet", "drug_disorder opioid_death drug_death",
 "suicide suicide_share", "lib_dem elec_dem expression human_rights women_power corruption impartial", "gdp_pc productivity median_income hours",
 "energy_pc energy_fossil_pc co2_pc fossil_share", "energy_renew_pc elec_renew fossil_share", "gini top1", "ev_sales ev_stock",
 "tax gov_spend social_spend", "edu_gdp edu_gov edu_primary gov_spend", "health_gdp health_pc gdp_pc", "tourists_pc tourism_gdp", "water_stress water_pc",
 "alcohol drank alcohol_death", "life_sat happy", "trust_courts trust_police trust_gov", "net_migration pop_growth foreign_born", "literacy literacy_long",
 "air_death indoor_air_death pm25", "obese_adult obese_child", "researchers rd_gdp", "homicide child_homicide",
]

def measures():
    out = []
    for domain, text in CATALOG.items():
        for line in text.strip().splitlines():
            # the column regex may itself contain "|", so peel fields off both ends
            p = line.split(" | ") if " | " in line else []
            head, tail = p[:3], [x.strip() for x in " | ".join(p[3:]).split("|")]
            flags, direction, col = tail[-1], tail[-2], "|".join(tail[:-2]).strip()
            out.append(dict(id=head[0].strip(), label=head[1].strip(), chart=head[2].strip(), col=col,
                            dir={"+": 1, "-": -1, "0": 0}[direction], flags=flags.split(), domain=domain))
    assert len({m["id"] for m in out}) == len(out), "duplicate id"
    return out
