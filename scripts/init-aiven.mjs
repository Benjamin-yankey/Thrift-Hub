import pg from 'pg';
const { Pool } = pg;

const rawUrl = (process.env.DATABASE_URL || '').split('?')[0];

if (!rawUrl) {
  console.error("Please provide DATABASE_URL in your environment or .env.local");
  process.exit(1);
}

const pool = new Pool({
  connectionString: rawUrl,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  console.log('Connecting to Aiven PostgreSQL...');
  const client = await pool.connect();
  try {
    console.log('Creating extensions and tables...');
    await client.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;

      CREATE TABLE IF NOT EXISTS products (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'uncategorized',
        price NUMERIC NOT NULL,
        currency TEXT NOT NULL DEFAULT 'GHS',
        sizes TEXT[] NOT NULL DEFAULT '{}',
        inventory JSONB NOT NULL DEFAULT '{}'::jsonb,
        low_stock_threshold INTEGER NOT NULL DEFAULT 1 CHECK (low_stock_threshold >= 0),
        description TEXT NOT NULL DEFAULT '',
        images TEXT[] NOT NULL DEFAULT '{}',
        image_alt TEXT NOT NULL DEFAULT '',
        material TEXT NOT NULL DEFAULT '',
        video_url TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','low-stock','last-one','sold-out','coming-soon')),
        featured BOOLEAN NOT NULL DEFAULT false,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS products_sort_order_idx ON products (sort_order);

      ALTER TABLE products
        ADD COLUMN IF NOT EXISTS inventory JSONB NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 1
          CHECK (low_stock_threshold >= 0);

      UPDATE products
      SET inventory = COALESCE(
        (
          SELECT jsonb_object_agg(
            size_value.size,
            CASE
              WHEN products.status = 'sold-out' THEN 0
              WHEN products.status = 'last-one' AND size_value.position > 1 THEN 0
              ELSE 1
            END
          )
          FROM unnest(products.sizes) WITH ORDINALITY AS size_value(size, position)
        ),
        '{}'::jsonb
      )
      WHERE inventory = '{}'::jsonb;

      CREATE TABLE IF NOT EXISTS messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS messages_created_at_idx ON messages (created_at DESC);

      CREATE TABLE IF NOT EXISTS media (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        data BYTEA NOT NULL,
        size INTEGER NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS media_created_at_idx ON media (created_at DESC);

      CREATE TABLE IF NOT EXISTS customers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        phone TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS orders (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
        product_id UUID REFERENCES products(id) ON DELETE SET NULL,
        product_name TEXT NOT NULL,
        product_slug TEXT NOT NULL,
        size TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        unit_price NUMERIC NOT NULL CHECK (unit_price >= 0),
        total_amount NUMERIC NOT NULL CHECK (total_amount >= 0),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','ready','completed','cancelled')),
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS promotions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        sale_price NUMERIC NOT NULL CHECK (sale_price >= 0),
        starts_at TIMESTAMPTZ NOT NULL,
        ends_at TIMESTAMPTZ NOT NULL,
        active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CHECK (ends_at > starts_at)
      );

      CREATE TABLE IF NOT EXISTS admin_activity (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        actor_email TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX IF NOT EXISTS customers_created_at_idx ON customers (created_at DESC);
      CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
      CREATE INDEX IF NOT EXISTS orders_status_created_at_idx ON orders (status, created_at DESC);
      CREATE INDEX IF NOT EXISTS orders_customer_id_idx ON orders (customer_id);
      CREATE INDEX IF NOT EXISTS promotions_product_schedule_idx ON promotions (product_id, active, starts_at, ends_at);
      CREATE INDEX IF NOT EXISTS admin_activity_created_at_idx ON admin_activity (created_at DESC);

      CREATE TABLE IF NOT EXISTS admin_users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE OR REPLACE FUNCTION set_updated_at()
      RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN
        new.updated_at = now();
        RETURN new;
      END;
      $$;

      DROP TRIGGER IF EXISTS products_set_updated_at ON products;
      CREATE TRIGGER products_set_updated_at
      BEFORE UPDATE ON products
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();

      CREATE OR REPLACE FUNCTION set_business_updated_at()
      RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN
        NEW.updated_at = now();
        RETURN NEW;
      END;
      $$;

      DROP TRIGGER IF EXISTS customers_set_updated_at ON customers;
      CREATE TRIGGER customers_set_updated_at
      BEFORE UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION set_business_updated_at();

      DROP TRIGGER IF EXISTS orders_set_updated_at ON orders;
      CREATE TRIGGER orders_set_updated_at
      BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION set_business_updated_at();
    `);
    console.log('Tables created successfully.');

    const seedProducts = [
      {
        slug: 'coachs-bomber',
        name: "Coach's Bomber, Chopped & Patched",
        category: 'jackets',
        price: 240,
        sizes: ['M', 'L'],
        description: 'Varsity bomber with the sleeves shortened and an elbow patch reworked from an old flight jacket.',
        images: ['/products/coachs-bomber.svg'],
        image_alt: 'Illustration of a reworked orange and charcoal varsity bomber jacket with an elbow patch',
        material: 'wool & leather',
        status: 'new',
        featured: true,
        sort_order: 1
      },
      {
        slug: 'wide-leg-denim',
        name: 'Wide-Leg Denim, Sun-Bleached',
        category: 'jeans',
        price: 165,
        sizes: ['30', '32', '34'],
        description: "Raw hem, faded true at the knee from someone else's decade of wear.",
        images: ['/products/wide-leg-denim.svg'],
        image_alt: 'Illustration of faded teal wide-leg denim jeans with a raw hem',
        material: '100% denim',
        status: 'low-stock',
        featured: false,
        sort_order: 2
      },
      {
        slug: 'chain-stitch-flannel',
        name: 'Chain-Stitch Flannel',
        category: 'shirts',
        price: 95,
        sizes: ['S', 'M'],
        description: 'Overshirt with hand chain-stitched cuffs, found with the tags still folded in the pocket.',
        images: ['/products/chain-stitch-flannel.svg'],
        image_alt: 'Illustration of a charcoal and orange plaid flannel overshirt',
        material: 'cotton flannel',
        status: 'new',
        featured: false,
        sort_order: 3
      },
      {
        slug: 'cargo-pants',
        name: 'Cargo Pants, Double-Knee',
        category: 'cargo-pants',
        price: 150,
        sizes: ['30', '32'],
        description: 'Reinforced knee patch left visible on purpose. Six pockets, all of them functional.',
        images: ['/products/cargo-pants.svg'],
        image_alt: 'Illustration of charcoal cargo pants with a teal knee patch',
        material: 'heavy ripstop',
        status: 'last-one',
        featured: false,
        sort_order: 4
      },
      {
        slug: 'canvas-high-tops',
        name: 'Canvas High-Tops, Re-Laced',
        category: 'sneakers',
        price: 130,
        sizes: ['40', '41', '42'],
        description: 'Cleaned by hand and re-laced in contrast teal. The sole still has some road left in it.',
        images: ['/products/canvas-high-tops.svg'],
        image_alt: 'Illustration of charcoal canvas high-top sneakers with teal laces',
        material: 'canvas & rubber',
        status: 'sold-out',
        featured: false,
        sort_order: 5
      },
      {
        slug: 'boxy-graphic-tee',
        name: 'Boxy Graphic Tee, Screen-Stitched',
        category: 't-shirts',
        price: 75,
        sizes: ['S', 'M', 'L'],
        description: 'Oversized fit with a hand-stitched chest patch — the print never cracked because it was never printed, it was appliqued.',
        images: ['/products/boxy-graphic-tee.svg'],
        image_alt: 'Illustration of a teal boxy t-shirt with a charcoal chest print patch',
        material: '100% cotton',
        status: 'new',
        featured: false,
        sort_order: 6
      },
      {
        slug: 'pleated-trousers',
        name: 'Pleated Trousers, Taken In',
        category: 'trousers',
        price: 140,
        sizes: ['30', '32', '34'],
        description: 'Front-pleat trousers taken in at the waist by hand. Gold pinstripe running the outseam, original crease still holding.',
        images: ['/products/pleated-trousers.svg'],
        image_alt: 'Illustration of charcoal pleated trousers with a gold pinstripe',
        material: 'wool blend',
        status: 'low-stock',
        featured: false,
        sort_order: 7
      },
      {
        slug: 'canvas-tote',
        name: 'Canvas Tote, Patch-Repaired',
        category: 'bags',
        price: 60,
        sizes: ['One Size'],
        description: 'Heavyweight canvas tote with a hand-sewn teal patch over the one spot that wore through. Everything else on it has years left.',
        images: ['/products/canvas-tote.svg'],
        image_alt: 'Illustration of a cream canvas tote bag with a teal patch repair',
        material: 'canvas',
        status: 'new',
        featured: false,
        sort_order: 8
      },
      {
        slug: 'combat-boots',
        name: 'Combat Boots, Resoled',
        category: 'boots',
        price: 195,
        sizes: ['41', '42', '43'],
        description: 'Full-grain leather boots, resoled in contrast teal rubber once the originals wore through. Laces swapped for gold paracord.',
        images: ['/products/combat-boots.svg'],
        image_alt: 'Illustration of charcoal combat boots with a teal resoled sole and gold laces',
        material: 'full-grain leather',
        status: 'last-one',
        featured: false,
        sort_order: 9
      }
    ];

    for (const p of seedProducts) {
      await client.query(`
        INSERT INTO products (slug, name, category, price, sizes, inventory, description, images, image_alt, material, status, featured, sort_order)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT (slug) DO UPDATE SET
          name = EXCLUDED.name,
          category = EXCLUDED.category,
          price = EXCLUDED.price,
          sizes = EXCLUDED.sizes,
          description = EXCLUDED.description,
          material = EXCLUDED.material,
          status = EXCLUDED.status,
          featured = EXCLUDED.featured,
          sort_order = EXCLUDED.sort_order;
      `, [p.slug, p.name, p.category, p.price, p.sizes, JSON.stringify(Object.fromEntries(p.sizes.map((size, index) => [size, p.status === 'sold-out' || (p.status === 'last-one' && index > 0) ? 0 : 1]))), p.description, p.images, p.image_alt, p.material, p.status, p.featured, p.sort_order]);
    }
    console.log('Seed products inserted successfully.');

    const res = await client.query('SELECT count(*) FROM products;');
    console.log('Total products in Aiven:', res.rows[0].count);

  } finally {
    client.release();
    await pool.end();
  }
}

run().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
