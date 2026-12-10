import argparse
from itertools import combinations
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET

from sumo_runtime import sumo_binary


SIMULATION = Path(__file__).resolve().parents[1]
APPROACH_COORDINATES = {"N": (200, 400), "E": (400, 200), "S": (200, 0), "W": (0, 200)}
APPROACHES = tuple(APPROACH_COORDINATES)
JUNCTION = "J0"


def write_xml(path, root):
    ET.indent(root)
    ET.ElementTree(root).write(path, encoding="utf-8", xml_declaration=True)


def plain_network(directory):
    nodes = ET.Element("nodes")
    ET.SubElement(nodes, "node", id=JUNCTION, x="200", y="200", type="traffic_light")
    edges = ET.Element("edges")
    turns = ET.Element("connections")
    for index, (approach, (x, y)) in enumerate(APPROACH_COORDINATES.items()):
        ET.SubElement(nodes, "node", id=approach, x=str(x), y=str(y), type="dead_end")
        inbound = f"{approach}_in"
        for name, start, end in ((inbound, approach, JUNCTION), (f"{approach}_out", JUNCTION, approach)):
            ET.SubElement(edges, "edge", {"id": name, "from": start, "to": end, "numLanes": "2", "speed": "13.89"})
        for offset, lane in ((-1, "0"), (2, "0"), (1, "1")):
            destination = APPROACHES[(index + offset) % len(APPROACHES)]
            ET.SubElement(turns, "connection", {
                "from": inbound, "to": f"{destination}_out", "fromLane": lane, "toLane": lane,
            })
    inputs = []
    for option, filename, root in (
        ("--node-files", "junction.nod.xml", nodes),
        ("--edge-files", "junction.edg.xml", edges),
        ("--connection-files", "junction.con.xml", turns),
    ):
        path = directory / filename
        write_xml(path, root)
        inputs.extend((option, str(path)))
    return inputs


def junction_links(network):
    from sumolib.net import readNet

    junction = readNet(str(network)).getNode(JUNCTION)
    links = sorted(junction.getConnections(), key=lambda link: link.getTLLinkIndex())
    if [link.getTLLinkIndex() for link in links] != list(range(12)):
        raise ValueError("Expected exactly twelve individually controlled movements.")
    if sorted(junction.getLinkIndex(link) for link in links) != list(range(12)):
        raise ValueError("Controlled internal lanes do not match the junction conflict matrix.")
    return junction, links


def fixed_time_phases(network):
    junction, links = junction_links(network)
    red = "r" * len(links)
    phases = []
    for approach in APPROACHES:
        active = [i for i, link in enumerate(links) if link.getFrom().getID() == f"{approach}_in"]
        if len(active) != 3:
            raise ValueError(f"Expected three controlled movements on approach {approach}.")
        for first, second in combinations((junction.getLinkIndex(links[i]) for i in active), 2):
            if junction.areFoes(first, second) or junction.areFoes(second, first):
                raise ValueError(f"Generated junction marks two {approach} movements as foes.")
        green = "".join("G" if index in active else "r" for index in range(len(links)))
        phases.extend(((20, green, f"{approach}_green"), (3, green.replace("G", "y"), f"{approach}_yellow"),
                       (5, red, f"{approach}_clearance")))
    return phases


def build(output: Path):
    if output.exists():
        raise FileExistsError(f"Choose a new network output path: {output}")
    with TemporaryDirectory() as temp:
        folder = Path(temp)
        base = folder / "base.net.xml"
        final = folder / "final.net.xml"
        definition = folder / "fixed_time.tll.xml"
        command = [sumo_binary("netconvert"), *plain_network(folder), "--no-turnarounds", "true"]
        run([*command, "--output-file", str(base)], check=True)
        phases = fixed_time_phases(base)
        root = ET.Element("tlLogics")
        program = ET.SubElement(root, "tlLogic", id=JUNCTION, type="static", programID="0", offset="0")
        for seconds, state, name in phases:
            ET.SubElement(program, "phase", duration=str(seconds), state=state, name=name)
        write_xml(definition, root)
        run([*command, "--tllogic-files", str(definition), "--output-file", str(final)], check=True)
        network = ET.parse(final).getroot()
        programs = network.findall("tlLogic")
        if len(programs) != 1 or programs[0].get("type") != "static":
            raise ValueError("Expected a single embedded fixed-time signal program.")
        actual = [(float(p.get("duration")), p.get("state"), p.get("name")) for p in programs[0].findall("phase")]
        if actual != fixed_time_phases(final):
            raise ValueError("Embedded phases do not match the final controlled links.")
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("xb") as stream:
            # Serialize the SUMO-generated tree without the temporary build paths in its comment.
            ET.indent(network)
            ET.ElementTree(network).write(stream, encoding="utf-8", xml_declaration=True)
            stream.write(b"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate the fixed-time four-way SUMO network using netconvert.")
    parser.add_argument("--output", type=Path, default=SIMULATION / "networks" / "single_junction.net.xml")
    build(parser.parse_args().output)
