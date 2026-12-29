# How rich countries compare

Compares 39 high-income countries on the measures in `interesting_measures.txt`, using Our World in Data,
plus topic pages that add OECD data. Affordability and labor laws & benefits are ready.

**Open the app:** double-click `docs/index.html`. No server or internet needed.

**Update the data:**

    pip install pandas scipy scikit-learn openpyxl
    python fetch.py --refresh    # download all charts into data/raw
    python sources.py --refresh  # download the OECD files behind the topic pages (hourly limit, so don't repeat it often)
    python analyze.py            # rebuild docs/data.js
    python analyze_topics.py     # rebuild docs/topics-data.js (run last, it reuses data.js)

**Change what is included:** edit `catalog.py`. It holds the country list, the chart behind each measure,
whether higher or lower counts as better, and notes. Topic pages work the same way through `topics.py`.
Run the commands again (without `--refresh`) afterwards.

The outcomes on the Ranking and Country scores pages, and the measures inside each, are listed in `RANK` in `topics.py`.
`data/extra_outcomes.csv` holds social mobility and health care access figures. It is a fixed file, so the update commands don't refresh it.

Visitors can also change what counts as good, bad or neutral inside the app. Those choices are saved only in their
own browser; `catalog.py` and `topics.py` hold the defaults.

## How the numbers are made

- Pay is shown for the median worker. The OECD only publishes average wages, so the median is worked out in
  `analyze_topics.py` (`median_share`, `at_median`) from minimum-wage ratios or Eurostat pay surveys.
- Each country's latest value is used. Values older than 2010 are shown but kept out of all statistics.
- **Links** are Spearman rank correlations, with Benjamini-Hochberg adjusted q-values. The GDP check is a partial
  rank correlation. The over-time check uses 5-year averages since 1995, removing each country's and each period's average.
- **Groups** are Ward clusters on standardised measures. Skewed measures are logged, each area gets equal total
  weight, and gaps are filled from the 5 most similar countries. Near-duplicates such as the HDI variants count once.
- **Similarity** is the average gap in standardised values, with areas weighted equally.
- **Ranking scores** average the standardised measures in an outcome. Extreme values are capped and measures that move
  together count once. Outcomes count equally unless a visitor changes the shares, and a total needs at least 75% of them.
  Past years compare only the measures and countries that have figures for both dates (within two years).
- **Country types** on a topic page use the same method on that topic's core measures only. Policies are kept out of the
  sorting and compared afterwards. "Clear" and "likely" come from shuffling countries between types 1,000 times.
- **Household budget** is a model: OECD take-home pay for a set family, minus housing, childcare, a basic healthy diet and
  average out-of-pocket health costs, energy, water and transport. US and Swiss health premiums are added from the sources linked on the page.
- **Health costs** are average out-of-pocket spending plus the premiums in `PREMIUMS` (`topics.py`), as a share of median take-home pay.
  Premiums cover one year and only the US and Switzerland, so those two have no history on this measure. Update them by hand.
- **Prices** compare price levels at market exchange rates (OECD average is 100), or divide them by local take-home pay.
  Consumer price indices give the change over time. No official source with comparable purchase prices for homes was found.
- None of this shows cause and effect.
