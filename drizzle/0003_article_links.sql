CREATE TABLE "article_links" (
	"article_a" uuid NOT NULL,
	"article_b" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "article_links_article_a_article_b_pk" PRIMARY KEY("article_a","article_b"),
	CONSTRAINT "article_links_ordered" CHECK ("article_links"."article_a" < "article_links"."article_b")
);
--> statement-breakpoint
ALTER TABLE "article_links" ADD CONSTRAINT "article_links_article_a_articles_id_fk" FOREIGN KEY ("article_a") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_links" ADD CONSTRAINT "article_links_article_b_articles_id_fk" FOREIGN KEY ("article_b") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "article_links_article_b_idx" ON "article_links" USING btree ("article_b");