"""Download the sources behind the topic pages (affordability, labor) into data/raw/extra.

    python sources.py             fetch what is missing
    python sources.py --refresh   fetch everything again

OECD files are trimmed to the 39 countries and the columns used here. The OECD allows a limited
number of downloads per hour, so a full refresh should not be repeated many times in a row.
"""
import io, itertools, json, sys
from concurrent.futures import ThreadPoolExecutor
import pandas as pd
from fetch import RAW, fetch as fetch_owid, get

EXTRA = RAW / "extra"
ISO = dict(zip("AUS AUT BEL CAN CHL HRV CYP CZE DNK EST FIN FRA DEU GRC HUN ISL IRL ISR ITA JPN LVA LTU LUX MLT NLD NZL NOR POL PRT SGP SVK SVN KOR ESP SWE CHE TWN GBR USA".split(),
    ["Australia", "Austria", "Belgium", "Canada", "Chile", "Croatia", "Cyprus", "Czechia", "Denmark", "Estonia", "Finland", "France", "Germany", "Greece", "Hungary", "Iceland", "Ireland", "Israel", "Italy", "Japan", "Latvia", "Lithuania", "Luxembourg", "Malta", "Netherlands", "New Zealand", "Norway", "Poland", "Portugal", "Singapore", "Slovakia", "Slovenia", "South Korea", "Spain", "Sweden", "Switzerland", "Taiwan", "United Kingdom", "United States"]))

CPI = ["_T", "CP01", "CP03", "CP04", "CP041", "CP045", "CP0722", "CP05", "CP06", "CP07", "CP08", "CP09", "CP10", "CP11"]
# name: (agency, dataflow, version, key, start year, {column: values to keep})
OECD = {
"house": ("OECD.ECO.MPD", "DSD_AN_HOUSE_PRICES@DF_HOUSE_PRICES", "1.0", "all", 1990, dict(FREQ=["A"], MEASURE=["HPI", "HPI_YDH", "RHP", "RPI"])),
"epl": ("OECD.ELS.JAI", "DSD_EPL@DF_EPL", "1.0", "all", 1985, dict(MEASURE=["EPL_OV", "EPL_T"], VERSION=["VERSION1", "VERSION4"])),
"ncc": ("OECD.ELS.JAI", "DSD_TAXBEN_NCC@DF_NCC", "1.1", "..PT_INC_DISP_HH.AW67+AW100.C_C2+S_C2....YES.YES._T.", 2001, dict(INCOME_PART=["AW67", "AW100", "_Z"])),
"ia": ("OECD.ELS.JAI", "DSD_TAXBEN_IA@DF_IA", "1.0", "all", 2001, dict(UNIT_MEASURE=["PT_INC_DISP_HH_MEDIAN"], HOUSEHOLD_TYPE=["S_C0", "S_C2", "C_C2"], HOUSE_BENEFIT=["YES"])),
"nrr": ("OECD.ELS.JAI", "DSD_TAXBEN_NRR@DF_NRR", "1.0", "..PT_INC_DISP_HH_BJL.S_C0..AW67+AW100._Z.M2+M7+M13+M25.YES.YES.A", 2001, {}),
"wage": ("OECD.ELS.SAE", "DSD_EARNINGS@AV_AN_WAGE", "1.0", "all", 1990, dict(UNIT_MEASURE=["USD_PPP"], PRICE_BASE=["Q"])),
"deci": ("OECD.ELS.SAE", "DSD_EARNINGS@DEC_I", "1.0", "all", 1990, dict(SEX=["_T"])),
"gwg": ("OECD.ELS.SAE", "DSD_EARNINGS@GENDER_WAGE_GAP", "1.1", "all", 1990, dict(AGGREGATION_OPERATION=["MEDIAN", "D1", "D9"])),
"minave": ("OECD.ELS.SAE", "DSD_EARNINGS@MIN2AVE", "1.0", "all", 1985, dict(AGGREGATION_OPERATION=["MEDIAN", "MEAN"])),
"cbc": ("OECD.ELS.SAE", "DSD_TUD_CBC@DF_CBC", "1.0", "all", 1985, {}),
"tud": ("OECD.ELS.SAE", "DSD_TUD_CBC@DF_TUD", "1.0", "all", 1985, {}),
"wealth": ("OECD.WISE.INE", "DSD_WEALTH@DF_WEALTH", "1.0", "all", 2005, dict(MEASURE=["SH_LFA_B"], THRESHOLD=["PL_25"])),
"idd": ("OECD.WISE.INE", "DSD_WISE_IDD@DF_IDD", "1.0", "all", 2000, dict(MEASURE=["PR_INC_DISP"], AGE=["_T", "Y_LT18", "Y18T25", "Y_GT65"], POVERTY_LINE=["PL_50"], METHODOLOGY=["METH2012"], DEFINITION=["D_CUR"])),
"tw": ("OECD.CTP.TPS", "DSD_TAX_WAGES_COMP@DF_TW_COMP", "2.1", "all", 2000, dict(MEASURE=["GEBT", "NIAT", "NPATR"], UNIT_MEASURE=["USD_PPP", "XDC", "PT_WG_EARN_G"])),
"ppp": ("OECD.SDD.TPS", "DSD_PPP@DF_PPP_CPL", "1.1", "all", 2015, dict(ANALYTICAL_CATEGORIES=["E011", "A010101", "A010201", "A0103", "A0104", "A0105", "A0106", "A0107", "A010701", "A0108", "A0109", "A0110", "A0111"], BASE_REF_AREA=["OECD"])),
# what households spend by purpose, in the old and the new classification (countries are moving from one to the other)
"spend": ("OECD.SDD.NAD", "DSD_NAMAIN10@DF_TABLE5_T501", "", "A.......CP044+CP045+CP07+_T.XDC.V..", 1995, {}),
"spend18": ("OECD.SDD.NAD", "DSD_NAMAIN10@DF_TABLE5A_T501", "", "A.......CP044+CP045+CP07+_T.XDC.V..", 1995, {}),
# consumer prices by category, same two classifications
"cpi": ("OECD.SDD.TPS", "DSD_PRICES@DF_PRICES_ALL", "", ".A.N.CPI.IX..N._Z", 2000, dict(EXPENDITURE=CPI)),
"cpi18": ("OECD.SDD.TPS", "DSD_PRICES_COICOP2018@DF_PRICES_C2018_ALL", "", ".A.N.CPI.IX..N._Z", 2000, dict(EXPENDITURE=CPI)),
}
EXCEL = {
"leave": "Family_Database/PF2_1_Parental_leave_systems.xlsx",
"leave_history": "Family_Database/PF2_5_Trends_in_leave_entitlements_around_childbirth.xlsx",
"housing_costs": "Affordable_Housing_Database/HC1-2-Housing-costs-over-income.xlsx",
"tenure": "Affordable_Housing_Database/HM1-3-Housing-tenures.xlsx",
}
# mean and median yearly pay of full-time staff, every four years. Fills in median pay where there is no minimum wage to work it out from.
EUROSTAT = {"ses": "earn_ses_annual?format=JSON&lang=EN&nace_r2=B-S_X_O&isco08=TOTAL&sex=T&age=TOTAL&worktime=FT&indic_se=MEAN_E_EUR&indic_se=MED_E_EUR"}
GEO = dict(zip("AT BE CH CY CZ DE DK EE EL ES FI FR HR HU IE IS IT LT LU LV MT NL NO PL PT SE SI SK UK".split(), "AUT BEL CHE CYP CZE DEU DNK EST GRC ESP FIN FRA HRV HUN IRL ISL ITA LTU LUX LVA MLT NLD NOR POL PRT SWE SVN SVK GBR".split()))
OWID = ["incomes-across-distribution-wb?decile=all&indicator=avg&period=year&survey_comparability=no_spells", "inflation-of-consumer-prices",
        "share-of-consumer-expenditure-spent-on-food", "cost-healthy-diet", "share-of-out-of-pocket-expenditure-on-healthcare", "out-of-pocket-expenditure-per-capita-on-healthcare"]
DROP = {"TABLE_IDENTIFIER", "CURRENCY", "REF_YEAR_PRICE", "DURABILITY", "DATAFLOW", "DECIMALS", "UNIT_MULT", "CONF_STATUS", "OBS_STATUS"}

def oecd(name, refresh):
    out = EXTRA / f"{name}.csv"
    if out.exists() and not refresh: return
    agency, flow, ver, key, start, keep = OECD[name]
    d = pd.read_csv(io.BytesIO(get(f"https://sdmx.oecd.org/public/rest/data/{agency},{flow},{ver}/{key}?dimensionAtObservation=AllDimensions&format=csvfile&startPeriod={start}", 170)), low_memory=False)
    d = d[d.REF_AREA.isin(ISO)].dropna(subset=["OBS_VALUE"])
    for c, v in keep.items(): d = d[d[c].astype(str).isin(v)]
    if d.empty: raise RuntimeError("no rows left after filtering")
    d = d.assign(REF_AREA=d.REF_AREA.map(ISO)).drop(columns=[c for c in d if c in DROP or (c not in keep and c not in ("REF_AREA", "TIME_PERIOD", "OBS_VALUE") and d[c].nunique(dropna=False) == 1)])
    d.sort_values([c for c in d if c != "OBS_VALUE"]).to_csv(out, index=False, lineterminator="\n")

def eurostat(name, refresh):
    out = EXTRA / f"{name}.csv"
    if out.exists() and not refresh: return
    j = json.loads(get("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/" + EUROSTAT[name], 90))
    codes = [sorted(ix := j["dimension"][i]["category"]["index"], key=ix.get) for i in j["id"]]
    rows = [(*k, j["value"][str(n)]) for n, k in enumerate(itertools.product(*codes)) if j["value"].get(str(n)) is not None]
    d = pd.DataFrame(rows, columns=[*j["id"], "value"])
    d = d[d.geo.isin(GEO)].assign(REF_AREA=lambda x: x.geo.map(GEO).map(ISO), TIME_PERIOD=lambda x: x.time.astype(int))
    d = d.pivot(index=["REF_AREA", "TIME_PERIOD"], columns="indic_se", values="value").dropna().reset_index()
    if d.empty: raise RuntimeError("no rows left after filtering")
    d.to_csv(out, index=False, lineterminator="\n")

def excel(name, refresh):
    out = EXTRA / f"{name}.xlsx"
    if out.exists() and not refresh: return
    body = get("https://webfs.oecd.org/els-com/" + EXCEL[name], 90)
    if body[:2] != b"PK": raise RuntimeError("not an Excel file")
    out.write_bytes(body)

def owid(chart, refresh):
    _, err = fetch_owid(chart, refresh)
    if err: raise RuntimeError(err)

def main():
    EXTRA.mkdir(parents=True, exist_ok=True)
    refresh = "--refresh" in sys.argv
    jobs = [(f, n) for f, group in ((oecd, OECD), (eurostat, EUROSTAT), (excel, EXCEL), (owid, OWID)) for n in group]
    def run(job):
        f, n = job
        try: f(n, refresh)
        except Exception as e: return f"  FAILED {f.__name__} {n} - {e}"
    with ThreadPoolExecutor(6) as pool: failed = [x for x in pool.map(run, jobs) if x]
    print(f"{len(jobs) - len(failed)}/{len(jobs)} sources available", *failed, sep="\n")

if __name__ == "__main__":
    main()
