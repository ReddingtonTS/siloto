CREATE TABLE "cles_acces" (
	"id" text PRIMARY KEY NOT NULL,
	"cle_publique" text NOT NULL,
	"compteur" bigint NOT NULL,
	"transports" jsonb NOT NULL,
	"nom" text NOT NULL,
	"cree_le" timestamp with time zone NOT NULL,
	"utilisee_le" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "codes_secours" (
	"empreinte" text PRIMARY KEY NOT NULL,
	"utilise_le" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "compte" (
	"id" integer PRIMARY KEY NOT NULL,
	"nom" text NOT NULL,
	"identifiant_webauthn" text NOT NULL,
	"cree_le" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "defis_utilises" (
	"empreinte" text PRIMARY KEY NOT NULL,
	"expire_le" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "etat_synchro" (
	"id" integer PRIMARY KEY NOT NULL,
	"rev" bigint NOT NULL,
	"epoque" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fiches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"champs" jsonb NOT NULL,
	"versions" jsonb NOT NULL,
	"rev" bigint NOT NULL,
	"supprime_le" timestamp with time zone,
	"purgee" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journal" (
	"id" uuid PRIMARY KEY NOT NULL,
	"action" text NOT NULL,
	"detail" text,
	"le" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "operations" (
	"op_id" uuid PRIMARY KEY NOT NULL,
	"resultat" jsonb NOT NULL,
	"le" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"empreinte" text NOT NULL,
	"appareil" text NOT NULL,
	"cree_le" timestamp with time zone NOT NULL,
	"vue_le" timestamp with time zone NOT NULL,
	"prouvee_le" timestamp with time zone NOT NULL,
	"expire_le" timestamp with time zone NOT NULL,
	CONSTRAINT "sessions_empreinte_unique" UNIQUE("empreinte")
);
--> statement-breakpoint
CREATE INDEX "fiches_rev" ON "fiches" USING btree ("rev");--> statement-breakpoint
CREATE INDEX "fiches_type" ON "fiches" USING btree ("type");--> statement-breakpoint
CREATE INDEX "journal_le" ON "journal" USING btree ("le");--> statement-breakpoint
CREATE INDEX "operations_le" ON "operations" USING btree ("le");--> statement-breakpoint
INSERT INTO "etat_synchro" ("id", "rev", "epoque") VALUES (1, 0, gen_random_uuid());
