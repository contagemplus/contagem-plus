export function SumoMemberAdminList({
  members = [],
}: {
  members?: { id: string; name: string; unit?: string }[];
}) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-semibold">Membros do SUMO</h2>

      <div className="mt-3 space-y-2">
        {members.map((member) => (
          <div key={member.id} className="rounded border p-3">
            <p className="font-medium">{member.name}</p>
            {member.unit && (
              <p className="text-sm">{member.unit}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
