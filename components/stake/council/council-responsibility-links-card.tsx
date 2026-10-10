import { MaterialSymbol } from "@/components/design-system";
import { getCouncilResponsibilityLinks, getCouncilStewardshipCatalogs } from "@/lib/services/stake-council-responsibilities";

export function CouncilResponsibilityLinksCard() {
  const links = getCouncilResponsibilityLinks();
  const catalogs = getCouncilStewardshipCatalogs();

  return (
    <section className="rounded-2xl border p-4">
      <div className="flex items-center gap-2">
        <MaterialSymbol icon="account_tree" />
        <h2 className="font-semibold">Relação entre responsabilidades</h2>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Organize como as mordomias se relacionam com organizações e indicadores.
      </p>

      <div className="mt-4 grid gap-3">
        {links.map((link) => {
          const stewardship = catalogs.stewardships.find(
            (item) => item.id === link.stewardshipId
          );

          return (
            <div key={link.stewardshipId} className="rounded-xl border p-3">
              <p className="font-medium">{stewardship?.name}</p>
              <p className="text-sm">
                Organização:{" "}
                {catalogs.organizations.find(
                  (item) => item.id === link.organizationId
                )?.name ?? "Não definida"}
              </p>
              <p className="text-sm">
                Indicadores relacionados: {link.indicatorIds.join(", ")}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
