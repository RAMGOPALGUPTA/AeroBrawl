CREATE TABLE air_relay (
 code TEXT NOT NULL,
 seat TEXT NOT NULL,
 secret TEXT NOT NULL,
 payload TEXT NOT NULL,
 updated INTEGER NOT NULL,
 PRIMARY KEY (code, seat)
);
--> statement-breakpoint
CREATE INDEX air_relay_expiry ON air_relay(updated);
