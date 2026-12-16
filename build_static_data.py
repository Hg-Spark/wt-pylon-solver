from __future__ import annotations

import argparse
from pathlib import Path

from datamine.aircraft import WPCOST, all_aircraft_ids, write_aircraft_index
from datamine.export import prepare_icons, write_aircraft
from datamine.source import DatamineSource


DEFAULT_OUTPUT = Path(__file__).resolve().parent / "frontend" / "public" / "data"


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate static wt-pylon-solver aircraft data.")
    parser.add_argument("aircraft", nargs="*", help="Exact Datamine aircraft IDs, e.g. su_34 f_15e")
    parser.add_argument("--all", action="store_true", help="Generate all flightmodels with WeaponSlots (requires --datamine-root).")
    parser.add_argument("--datamine-root", type=Path, help="Local War-Thunder-Datamine checkout.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--clean", action="store_true", help="Delete existing generated JSON before writing.")
    args = parser.parse_args()

    if args.all and not args.datamine_root:
        parser.error("--all requires --datamine-root so aircraft IDs can be enumerated locally")
    if not args.all and not args.aircraft:
        parser.error("provide aircraft IDs or use --all")

    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    if args.clean:
        for path in output.glob("*.json"):
            path.unlink()

    root = args.datamine_root.resolve() if args.datamine_root else None
    source = DatamineSource(root=root)
    unit_costs = source.read_json(WPCOST.as_posix())
    aircraft_ids = list(all_aircraft_ids(root, unit_costs)) if args.all and root else [item.lower() for item in args.aircraft]

    written = 0
    icon_types: set[str] = set()
    for aircraft in aircraft_ids:
        written += int(write_aircraft(aircraft, source, output, icon_types))

    if written == 0:
        raise SystemExit("No aircraft data was generated")

    if root is not None:
        prepare_icons(root, output, icon_types)
    write_aircraft_index(output, root, unit_costs)
    print(f"generated {written}/{len(aircraft_ids)} aircraft files in {output}")


if __name__ == "__main__":
    main()
