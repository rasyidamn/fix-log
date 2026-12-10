-- pgvector: disiapkan sekarang, kolom embedding ditambahkan di tahap 2
-- setelah model embedding (dan dimensinya) dipilih.
CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint

-- Full-text search artikel.
-- Tiap field diindeks dua kali:
--   'simple'     → kata persis (pesan error, kode seperti 0x0000011b, nama produk)
--   'indonesian' → stemming Bahasa Indonesia untuk kalimat biasa
-- Bobot: A = judul & keywords, B = gejala, C = penyebab & solusi.
CREATE OR REPLACE FUNCTION articles_search_vector_update() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  kw text := array_to_string(coalesce(NEW.keywords, '{}'::text[]), ' ');
BEGIN
  NEW.search_vector :=
      setweight(to_tsvector('simple',     coalesce(NEW.title, '')), 'A')
   || setweight(to_tsvector('indonesian', coalesce(NEW.title, '')), 'A')
   || setweight(to_tsvector('simple',     kw), 'A')
   || setweight(to_tsvector('indonesian', kw), 'A')
   || setweight(to_tsvector('simple',     coalesce(NEW.symptoms, '')), 'B')
   || setweight(to_tsvector('indonesian', coalesce(NEW.symptoms, '')), 'B')
   || setweight(to_tsvector('simple',     coalesce(NEW.cause, '')), 'C')
   || setweight(to_tsvector('indonesian', coalesce(NEW.cause, '')), 'C')
   || setweight(to_tsvector('simple',     coalesce(NEW.solution_text, '')), 'C')
   || setweight(to_tsvector('indonesian', coalesce(NEW.solution_text, '')), 'C');
  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER articles_search_vector_trigger
BEFORE INSERT OR UPDATE OF title, keywords, symptoms, cause, solution_text
ON articles
FOR EACH ROW EXECUTE FUNCTION articles_search_vector_update();
