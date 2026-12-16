# Query results

## Q1_channel_margin

How much do we earn on each sales channel after goods cost, Kaspi commission and delivery?

| channel | orders | revenue | margin | margin_pct |
|---|---|---|---|---|
| kaspi | 3,925 | 60,825,330.0 | 11,038,586.0 | 18.1 |
| instagram | 237 | 3,497,650.0 | 962,570.0 | 27.5 |
| whatsapp | 188 | 2,918,810.0 | 829,040.0 | 28.4 |

3 rows

## Q2_stockout_rate_by_month

What share of orders do we lose each month because the item is not in stock?

| month | orders | lost_no_stock | lost_pct | lost_sales |
|---|---|---|---|---|
| 2026-06 | 749 | 54 | 7.2 | 1,281,600.0 |
| 2026-07 | 741 | 45 | 6.1 | 1,059,700.0 |
| 2026-08 | 877 | 59 | 6.7 | 1,175,740.0 |
| 2026-09 | 793 | 61 | 7.7 | 1,251,840.0 |
| 2026-10 | 811 | 72 | 8.9 | 1,037,520.0 |
| 2026-11 | 920 | 66 | 7.2 | 1,208,640.0 |

6 rows

## Q3_top_products_by_margin

Which ten products bring the most margin?

| sku | name | category | units | revenue | margin | margin_pct |
|---|---|---|---|---|---|---|
| HG-CK-0027 | Kazan, cast iron black | Cookware | 287 | 9,009,250.0 | 3,102,602.0 | 34.4 |
| HG-TW-0216 | Plate set, 12 pcs large | Tableware | 65 | 1,255,150.0 | 369,217.0 | 29.4 |
| HG-TX-0295 | Tablecloth 150x220 model B | Textiles | 90 | 1,114,100.0 | 334,453.0 | 30.0 |
| HG-CL-0263 | Mop with bucket red | Cleaning | 67 | 850,530.0 | 301,565.0 | 35.5 |
| HG-KT-0135 | Knife set model B | Kitchen tools | 102 | 1,038,250.0 | 267,705.0 | 25.8 |
| HG-TW-0226 | Cutlery set, 24 pcs compact | Tableware | 71 | 1,056,290.0 | 238,135.0 | 22.5 |
| HG-CK-0041 | Baking tray beige | Cookware | 213 | 1,299,250.0 | 225,868.0 | 17.4 |
| HG-CK-0065 | Pressure cooker | Cookware | 19 | 576,970.0 | 217,070.0 | 37.6 |
| HG-CK-0061 | Pressure cooker white | Cookware | 57 | 1,095,670.0 | 209,702.0 | 19.1 |
| HG-CK-0040 | Wok grey | Cookware | 108 | 1,014,470.0 | 195,972.0 | 19.3 |

10 rows

## Q4_low_margin_products

Which products sell at less than 5% margin, so their price should be reviewed?

| sku | name | sale_price | purchase_cost | units | revenue | margin_pct |
|---|---|---|---|---|---|---|
| HG-CL-0256 | Dish rack grey | 4,790.0 | 3,780.0 | 227 | 1,077,250.0 | 3.6 |
| HG-CK-0058 | Grill pan compact | 13,890.0 | 11,040.0 | 51 | 704,220.0 | 2.8 |
| HG-TX-0284 | Apron model B | 5,990.0 | 4,480.0 | 114 | 677,460.0 | 0.5 |
| HG-ST-0088 | Glass food container set model C | 11,090.0 | 8,780.0 | 62 | 674,260.0 | 1.2 |
| HG-TX-0290 | Tablecloth 150x220 large | 8,890.0 | 6,770.0 | 70 | 615,180.0 | 2.4 |
| HG-ST-0096 | Plastic container set beige | 3,090.0 | 2,430.0 | 138 | 421,460.0 | -1.2 |
| HG-CK-0054 | Grill pan black | 9,690.0 | 7,750.0 | 42 | 404,070.0 | 1.2 |
| HG-ST-0121 | Vacuum storage bags grey | 5,990.0 | 4,470.0 | 51 | 301,890.0 | 3.4 |
| HG-TX-0276 | Kitchen towels, 4 pcs model C | 3,490.0 | 2,770.0 | 87 | 299,430.0 | -3.5 |
| HG-ST-0116 | Vacuum storage bags classic | 5,190.0 | 4,010.0 | 51 | 261,050.0 | -1.5 |
| HG-CK-0025 | Kazan, cast iron green | 20,290.0 | 16,210.0 | 12 | 235,360.0 | 2.4 |
| HG-ST-0118 | Vacuum storage bags small | 6,790.0 | 5,180.0 | 31 | 210,490.0 | 3.6 |
| HG-ST-0081 | Glass food container set classic | 5,490.0 | 4,170.0 | 36 | 195,990.0 | 2.2 |
| HG-CL-0252 | Dish rack red | 7,190.0 | 5,540.0 | 25 | 178,310.0 | 3.7 |
| HG-KT-0154 | Grater, 4-sided red | 2,990.0 | 2,310.0 | 53 | 156,370.0 | -2.4 |
| HG-ST-0105 | Spice rack classic | 7,390.0 | 5,670.0 | 20 | 147,800.0 | 4.3 |
| HG-KT-0137 | Knife set green | 11,990.0 | 9,390.0 | 12 | 143,880.0 | 3.3 |
| HG-ST-0109 | Drawer organiser green | 2,890.0 | 2,260.0 | 46 | 132,070.0 | -0.1 |
| HG-TX-0283 | Apron model A | 4,090.0 | 3,220.0 | 27 | 110,020.0 | -0.5 |
| HG-KT-0146 | Cutting board, bamboo grey | 5,090.0 | 3,910.0 | 21 | 105,870.0 | 0.4 |
| HG-CK-0001 | Frying pan premium | 14,090.0 | 10,760.0 | 7 | 95,810.0 | 1.7 |
| HG-ST-0106 | Spice rack beige | 5,990.0 | 4,450.0 | 14 | 82,660.0 | 4.5 |
| HG-CK-0012 | Saucepan model B | 12,690.0 | 10,090.0 | 6 | 76,140.0 | -0.9 |
| HG-KT-0151 | Grater, 4-sided model C | 3,590.0 | 2,660.0 | 21 | 74,310.0 | 4.8 |
| HG-CL-0270 | Sponges, 20 pcs model A | 2,290.0 | 1,810.0 | 31 | 70,300.0 | 1.5 |
| HG-ST-0128 | Bread box green | 7,890.0 | 6,160.0 | 8 | 63,120.0 | 3.2 |
| HG-KT-0169 | Silicone spatula set green | 4,190.0 | 3,320.0 | 15 | 62,010.0 | -0.8 |
| HG-CL-0249 | Microfibre cloths, 10 pcs | 2,790.0 | 2,140.0 | 21 | 57,470.0 | -0.3 |
| HG-KT-0159 | Kitchen scale classic | 5,690.0 | 4,320.0 | 9 | 50,640.0 | 3.4 |
| HG-ST-0099 | Spice rack large | 3,990.0 | 3,090.0 | 12 | 47,080.0 | 1.8 |
| HG-ST-0093 | Plastic container set red | 3,590.0 | 2,710.0 | 13 | 45,230.0 | 2.3 |
| HG-CK-0045 | Baking tray grey | 4,090.0 | 3,140.0 | 11 | 44,990.0 | 3.3 |
| HG-TW-0217 | Glass set of 6 small | 5,290.0 | 3,810.0 | 8 | 42,320.0 | 2.7 |
| HG-KT-0148 | Cutting board, bamboo model A | 5,190.0 | 3,850.0 | 8 | 41,520.0 | 1.8 |
| HG-TW-0194 | Piala set of 6 | 4,690.0 | 3,690.0 | 9 | 40,800.0 | 1.3 |
| HG-TX-0277 | Kitchen towels, 4 pcs grey | 4,390.0 | 3,210.0 | 9 | 39,510.0 | 4.3 |
| HG-ST-0072 | Canning jars, set of 6 model B | 5,590.0 | 4,450.0 | 7 | 38,010.0 | 1.3 |
| HG-TX-0282 | Kitchen towels, 4 pcs | 4,190.0 | 3,040.0 | 9 | 37,290.0 | 4.1 |
| HG-TX-0279 | Kitchen towels, 4 pcs red | 3,790.0 | 2,760.0 | 9 | 33,730.0 | 4.6 |
| HG-TX-0297 | Oven mitts, pair model B | 2,990.0 | 2,260.0 | 11 | 32,890.0 | 3.9 |
| HG-TW-0240 | Serving tray model B | 4,590.0 | 3,590.0 | 7 | 32,130.0 | 1.5 |
| HG-TW-0225 | Glass set of 6 large | 3,990.0 | 3,070.0 | 8 | 31,920.0 | 4.1 |
| HG-KT-0175 | Garlic press small | 2,090.0 | 1,570.0 | 10 | 20,480.0 | 4.0 |

43 rows

## Q5_repeat_customers

How many customers come back, and how much of the revenue do they bring?

| customers | repeat_customers | repeat_rate_pct | repeat_revenue_pct |
|---|---|---|---|
| 3,326 | 842 | 25.3 | 43.8 |

1 rows

## Q6_processing_time_by_weekday

How long does it take from order to dispatch, and on which days are we slowest?

| weekday | shipped_orders | avg_hours | within_12h_pct |
|---|---|---|---|
| 1 Mon | 703 | 10.9 | 46.2 |
| 2 Tue | 645 | 10.8 | 46.8 |
| 3 Wed | 604 | 10.9 | 46.5 |
| 4 Thu | 660 | 10.8 | 47.1 |
| 5 Fri | 664 | 10.5 | 50.5 |
| 6 Sat | 610 | 11.1 | 44.8 |
| 7 Sun | 536 | 10.6 | 48.9 |

7 rows

## Q7_reorder_list

Which products are at or below their reorder point, and how many days of stock are left?

| sku | name | supplier | stock_qty | reorder_point | on_order | sold_per_day | days_of_cover |
|---|---|---|---|---|---|---|---|
| HG-TX-0278 | Kitchen towels, 4 pcs small | Shymkent Textile | 0 | 2 | 3 | 0.21 | 0.0 |
| HG-CL-0246 | Microfibre cloths, 10 pcs classic | Astana Clean Supply | 0 | 3 | 3 | 0.18 | 0.0 |
| HG-ST-0115 | Drawer organiser small | Yiwu Household Goods | 0 | 2 | 3 | 0.14 | 0.0 |
| HG-KT-0136 | Knife set | Yiwu Household Goods | 0 | 3 | 6 | 0.14 | 0.0 |
| HG-KT-0177 | Garlic press model A | Yiwu Household Goods | 0 | 3 | 6 | 0.14 | 0.0 |
| HG-CL-0258 | Dish rack model B | Yiwu Household Goods | 0 | 3 | 6 | 0.14 | 0.0 |
| HG-ST-0080 | Glass food container set | Novosibirsk Glassware | 0 | 2 | 3 | 0.11 | 0.0 |
| HG-ST-0083 | Glass food container set white | Yiwu Household Goods | 0 | 2 | 3 | 0.11 | 0.0 |
| HG-KT-0139 | Knife set premium | Yiwu Household Goods | 0 | 2 | 3 | 0.11 | 0.0 |
| HG-TW-0221 | Glass set of 6 model A | Novosibirsk Glassware | 0 | 2 | 3 | 0.11 | 0.0 |
| HG-TW-0231 | Cutlery set, 24 pcs black | Urumqi Kitchen Export | 0 | 2 | 3 | 0.11 | 0.0 |
| HG-TX-0284 | Apron model B | Shymkent Textile | 2 | 14 | 8 | 1.18 | 1.7 |
| HG-CK-0027 | Kazan, cast iron black | Karaganda Metal Works | 4 | 30 | 16 | 2.07 | 1.9 |
| HG-ST-0096 | Plastic container set beige | Steppe Home Wholesale | 3 | 12 | 6 | 1.11 | 2.7 |
| HG-TW-0216 | Plate set, 12 pcs large | Almaty Posuda Trade | 2 | 6 | 3 | 0.64 | 3.1 |

15 rows
