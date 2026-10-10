"use client";

import { getCouncilStewardshipCatalogs } from "@/lib/services/stake-council-responsibilities";

export function CouncilStewardshipCatalogCard() {
  const catalogs = getCouncilStewardshipCatalogs();

  return (
    <section className="rounded-2xl border p-4">
      <h2 className="text-lg font-semibold">Bases de responsabilidades</h2>
      <p className="text-sm text-muted-foreground">
        Informações usadas para organizar mordomias e responsabilidades do Conselho.
      </p>
      <div className="mt-4 grid gap-3">
        <div>
          <strong>Mordomias</strong>
          <ul>{catalogs.stewardships.map(item => <li key={item.id}>{item.name}</li>)}</ul>
        </div>
        <div>
          <strong>Organizações</strong>
          <ul>{catalogs.organizations.map(item => <li key={item.id}>{item.name}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}
