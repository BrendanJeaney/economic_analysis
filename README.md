# How rich countries compare

Compares 39 high-income countries on the measures in `interesting_measures.txt`, using Our World in Data.

**Open the app:** double-click `docs/index.html`. No server or internet needed.

**Update the data:**

    pip install pandas scipy scikit-learn
    python fetch.py --refresh    # download all charts into data/raw
    python analyze.py            # rebuild docs/data.js

**Change what is included:** edit `catalog.py`. It holds the country list, the chart behind each measure,
whether higher or lower counts as better, and notes. Run both commands again (without `--refresh`) afterwards.

Visitors can also change what counts as good, bad or neutral inside the app. Those choices are saved only in their
own browser; `catalog.py` holds the defaults.

## How the numbers are made

- Each country's latest value is used. Values older than 2010 are shown but kept out of all statistics.
- **Links** are Spearman rank correlations, with Benjamini-Hochberg adjusted q-values. The GDP check is a partial
  rank correlation. The over-time check uses 5-year averages since 1995, removing each country's and each period's average.
- **Groups** are Ward clusters on standardised measures. Skewed measures are logged, each area gets equal total
  weight, and gaps are filled from the 5 most similar countries. Near-duplicates such as the HDI variants count once.
- **Similarity** is the average gap in standardised values, with areas weighted equally.
- None of this shows cause and effect.
