import type { MemberDoc } from "../lib/types";

export type SeatPlace =
  | { kind: "member"; member: MemberDoc; here: boolean }
  | { kind: "empty"; key: string };

export function seatPlaces(members: MemberDoc[], seatLimit: number, hereIds: ReadonlySet<string>): SeatPlace[] {
  const total = Math.max(seatLimit, members.length, 1);
  const places: SeatPlace[] = Array.from({ length: total }, (_, index) => ({
    kind: "empty",
    key: `open-${index}`,
  }));
  const step = total / Math.max(members.length, 1);
  members.forEach((member, index) => {
    const slot = members.length === 0 ? index : Math.min(total - 1, Math.floor(index * step));
    places[slot] = {
      kind: "member",
      member,
      here: hereIds.has(member.uid),
    };
  });
  if (members.length === 0 && seatLimit <= 0) return [];
  return places;
}

export function seatPosition(index: number, total: number): { left: string; top: string } {
  const count = Math.max(total, 1);
  const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
  const radius = count >= 9 ? 44 : count >= 6 ? 41 : 36;
  return {
    left: `${50 + Math.cos(angle) * radius}%`,
    top: `${50 + Math.sin(angle) * radius}%`,
  };
}

export function SeatMap({
  places,
  selectedUid,
  onSelect,
}: {
  places: SeatPlace[];
  selectedUid: string | null;
  onSelect: (uid: string | null) => void;
}) {
  return (
    <div className={`seat-map${places.length > 10 ? " dense" : ""}`} data-count={places.length}>
      <svg className="seat-table" viewBox="0 0 200 200" aria-hidden="true">
        <ellipse className="table-shadow" cx="100" cy="108" rx="58" ry="40" />
        <ellipse className="table-side" cx="100" cy="104" rx="52" ry="34" />
        <ellipse className="table-top" cx="100" cy="96" rx="52" ry="34" />
        <ellipse className="table-inlay" cx="100" cy="94" rx="34" ry="20" />
      </svg>
      <ul className="seat-ring">
        {places.map((place, index) => {
          const position = seatPosition(index, places.length);
          if (place.kind === "empty") {
            return (
              <li key={place.key} className="seat-spot" style={position}>
                <span className="seat-chip empty">Open</span>
              </li>
            );
          }
          const { member, here } = place;
          const selected = selectedUid === member.uid;
          return (
            <li key={member.uid} className="seat-spot" style={position}>
              <button
                type="button"
                className={`seat-chip${selected ? " selected" : ""}${here ? " here" : " away"}`}
                aria-pressed={selected}
                aria-label={`${member.displayName}, ${here ? "here" : "away"}`}
                onClick={() => onSelect(selected ? null : member.uid)}
              >
                {member.photo ? <img className="avatar seat" src={member.photo} alt="" /> : null}
                <span className="seat-name">{member.displayName}</span>
                <span className="seat-meta">{member.role === "owner" ? "Owner" : "Member"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
