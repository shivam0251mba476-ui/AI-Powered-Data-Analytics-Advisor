export interface SampleDatasetPreset {
  id: string;
  label: string;
  domain: string;
  description: string;
  fileName: string;
  csvGenerator: () => string;
}

// Deterministic pseudo-random generator for reproducible sample CSVs
function seededRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const SAMPLE_DATASETS: SampleDatasetPreset[] = [
  {
    id: 'banking-churn',
    label: 'Banking Customer Churn',
    domain: 'Banking & Financial Services',
    description: '180 customer accounts with tenure, balances, products, missing credit scores, duplicates, and imbalanced churn target.',
    fileName: 'banking_customer_churn.csv',
    csvGenerator: () => {
      const rand = seededRng(42);
      const geographies = ['Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Chennai'];
      const tiers = ['Standard', 'Gold', 'Platinum'];
      const lines = [
        'customer_id,geography,tier,age,tenure_months,balance_usd,num_products,credit_score,has_credit_card,is_active_member,estimated_salary,churned',
      ];
      const rows: string[] = [];
      for (let i = 1; i <= 176; i++) {
        const geo = geographies[Math.floor(rand() * geographies.length)];
        const tier = tiers[Math.floor(rand() * tiers.length)];
        const age = Math.floor(21 + rand() * 48);
        const tenure = Math.floor(1 + rand() * 96);
        const balance = rand() < 0.2 ? 0 : Math.round(1500 + rand() * 145000);
        const products = rand() < 0.55 ? 1 : rand() < 0.85 ? 2 : rand() < 0.96 ? 3 : 4;
        const creditScore = rand() < 0.06 ? '' : String(Math.floor(480 + rand() * 360));
        const hasCard = rand() < 0.72 ? 'Yes' : 'No';
        const isActive = rand() < 0.54 ? 'Yes' : 'No';
        const salary = Math.round(28000 + rand() * 160000);
        // Churn probability increases with age > 45, inactive, single product, low credit score
        const churnProb =
          0.08 +
          (age > 45 ? 0.16 : 0) +
          (isActive === 'No' ? 0.18 : 0) +
          (products >= 3 ? 0.22 : 0) +
          (balance > 90000 ? 0.08 : 0);
        const churned = rand() < churnProb * 0.45 ? 1 : 0;
        const rowStr = `CUST-${10000 + i},${geo},${tier},${age},${tenure},${balance},${products},${creditScore},${hasCard},${isActive},${salary},${churned}`;
        rows.push(rowStr);
      }
      // Inject 4 exact duplicate rows to test duplicate detection
      rows.push(rows[5], rows[18], rows[44], rows[72]);
      return [...lines, ...rows].join('\n');
    },
  },
  {
    id: 'retail-sales-forecast',
    label: 'Retail Sales Time-Series',
    domain: 'Retail & Demand Planning',
    description: '140 daily store sales records with promotion flags, foot traffic, discounts, and seasonal revenue trends.',
    fileName: 'retail_daily_sales.csv',
    csvGenerator: () => {
      const rand = seededRng(108);
      const regions = ['North', 'South', 'West', 'East'];
      const categories = ['Electronics', 'Apparel', 'Home Goods', 'Groceries'];
      const lines = [
        'date,store_region,primary_category,foot_traffic,avg_discount_pct,promo_active,marketing_spend,units_sold,daily_revenue',
      ];
      const start = new Date('2025-07-01T00:00:00Z').getTime();
      for (let i = 0; i < 140; i++) {
        const d = new Date(start + i * 24 * 3600 * 1000);
        const dateStr = d.toISOString().slice(0, 10);
        const region = regions[i % regions.length];
        const cat = categories[Math.floor(rand() * categories.length)];
        const isWeekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
        const promo = rand() < 0.28 ? 'Yes' : 'No';
        const trendBoost = i * 2.4;
        const traffic = Math.round(320 + trendBoost + (isWeekend ? 140 : 0) + (promo === 'Yes' ? 110 : 0) + rand() * 90);
        const discount = promo === 'Yes' ? Number((10 + rand() * 18).toFixed(1)) : Number((rand() * 5).toFixed(1));
        const mktSpend = Math.round(450 + (promo === 'Yes' ? 600 : 0) + rand() * 300);
        const units = Math.round(traffic * (0.28 + rand() * 0.08) * (1 + discount / 100));
        const revenue = Number((units * (34 + rand() * 18) * (1 - discount / 100)).toFixed(2));
        lines.push(`${dateStr},${region},${cat},${traffic},${discount},${promo},${mktSpend},${units},${revenue}`);
      }
      return lines.join('\n');
    },
  },
  {
    id: 'house-price-regression',
    label: 'House Price Valuation',
    domain: 'Real Estate & Property',
    description: '160 residential properties with square footage, bedrooms, school ratings, skewed luxury outliers, and sale price.',
    fileName: 'residential_property_prices.csv',
    csvGenerator: () => {
      const rand = seededRng(777);
      const neighborhoods = ['Oakridge', 'Midtown', 'Harborview', 'Westfield', 'Sunnyvale'];
      const conditions = ['Fair', 'Good', 'Very Good', 'Excellent'];
      const lines = [
        'property_id,neighborhood,condition,sqft_living,lot_sqft,bedrooms,bathrooms,year_built,school_rating,distance_to_transit_km,sale_price',
      ];
      for (let i = 1; i <= 160; i++) {
        const nb = neighborhoods[Math.floor(rand() * neighborhoods.length)];
        const cond = conditions[Math.floor(rand() * conditions.length)];
        const isLuxuryOutlier = i % 32 === 0;
        const sqft = isLuxuryOutlier ? Math.round(5200 + rand() * 2400) : Math.round(1100 + rand() * 2300);
        const lotSqft = Math.round(sqft * (1.8 + rand() * 2.2));
        const beds = Math.max(1, Math.min(6, Math.round(sqft / 650 + rand())));
        const baths = Number((Math.max(1, beds - 0.5 + (rand() < 0.4 ? 0.5 : 0))).toFixed(1));
        const yearBuilt = Math.floor(1955 + rand() * 69);
        const school = rand() < 0.04 ? '' : Number((4.5 + rand() * 5.2).toFixed(1));
        const transit = Number((0.3 + rand() * 8.5).toFixed(2));
        const nbMult = nb === 'Harborview' ? 1.32 : nb === 'Midtown' ? 1.18 : 1.0;
        const price = Math.round(
          (sqft * 235 + (yearBuilt - 1950) * 950 - transit * 6500 + rand() * 45000) * nbMult
        );
        lines.push(`PROP-${500 + i},${nb},${cond},${sqft},${lotSqft},${beds},${baths},${yearBuilt},${school},${transit},${price}`);
      }
      return lines.join('\n');
    },
  },
  {
    id: 'unlabelled-segmentation',
    label: 'Unlabelled Customer Behavior',
    domain: 'E-Commerce Behavioral Analytics',
    description: '150 unlabeled shopper profiles with visit frequency, basket value, recency, and support tickets (no target column).',
    fileName: 'ecommerce_shopper_behavior.csv',
    csvGenerator: () => {
      const rand = seededRng(991);
      const channels = ['Organic Search', 'Paid Social', 'Email Campaign', 'Direct', 'Referral'];
      const devices = ['Mobile App', 'Desktop Web', 'Mobile Web'];
      const lines = [
        'account_ref,acquisition_channel,primary_device,days_since_last_order,orders_last_12m,avg_basket_value,pages_per_session,support_tickets_12m,coupon_usage_rate',
      ];
      for (let i = 1; i <= 150; i++) {
        const ch = channels[Math.floor(rand() * channels.length)];
        const dev = devices[Math.floor(rand() * devices.length)];
        const segment = i % 3;
        const recency = segment === 0 ? Math.floor(2 + rand() * 20) : segment === 1 ? Math.floor(25 + rand() * 60) : Math.floor(90 + rand() * 180);
        const orders = segment === 0 ? Math.floor(10 + rand() * 18) : segment === 1 ? Math.floor(4 + rand() * 7) : Math.floor(1 + rand() * 3);
        const basket = Number((segment === 0 ? 110 + rand() * 140 : 42 + rand() * 75).toFixed(2));
        const pages = Number((3.2 + rand() * 11).toFixed(1));
        const tickets = rand() < 0.7 ? 0 : Math.floor(1 + rand() * 4);
        const coupon = Number((rand() * 0.85).toFixed(2));
        lines.push(`SHP-${2000 + i},${ch},${dev},${recency},${orders},${basket},${pages},${tickets},${coupon}`);
      }
      return lines.join('\n');
    },
  },
];
