"""Audit exported correction evidence without training or modifying a model."""
import argparse
from collections import Counter, defaultdict
import hashlib
import io
import json
from pathlib import Path
import zipfile

from rdkit import Chem
from rdkit.Chem.Scaffolds import MurckoScaffold


def canonical(smiles):
    molecule = Chem.MolFromSmiles(smiles) if smiles else None
    return Chem.MolToSmiles(molecule, canonical=True, isomericSmiles=True) if molecule else None


def audit(path):
    records = []
    with zipfile.ZipFile(path) as bundle:
        for line in bundle.read("reviews.jsonl").decode().splitlines():
            if not line.strip():
                continue
            record = json.loads(line)
            actual = hashlib.sha256(bundle.read(record["image_file"])).hexdigest()
            if actual != record["image_sha256"]:
                raise ValueError("Image checksum mismatch")
            record["canonical_corrected_smiles"] = canonical(record["corrected_smiles"])
            record["canonical_original_smiles"] = canonical(record["original_smiles"])
            records.append(record)
    by_image = defaultdict(list)
    for record in records:
        by_image[record["image_sha256"]].append(record)
    candidates = []
    conflicts = []
    invalid_labels = []
    metrics = Counter()
    for image_hash, history in by_image.items():
        latest = max(history, key=lambda item: item["sequence"])
        labels = {r["canonical_corrected_smiles"] for r in history if r["canonical_corrected_smiles"]}
        if len(labels) > 1:
            conflicts.append(image_hash)
            continue
        label = latest["canonical_corrected_smiles"]
        if not label:
            invalid_labels.append(image_hash)
            continue
        molecule = Chem.MolFromSmiles(label)
        scaffold = MurckoScaffold.MurckoScaffoldSmiles(mol=molecule, includeChirality=True)
        latest["molecule_group"] = hashlib.sha256(label.encode()).hexdigest()
        latest["scaffold_group"] = hashlib.sha256((scaffold or label).encode()).hexdigest()
        latest["audit_status"] = "eligible_for_dataset_curation"
        candidates.append(latest)
        if latest["recognition_provenance"] == "server_recorded":
            metrics["verified_recognition_pairs"] += 1
            if not latest["canonical_original_smiles"]:
                metrics["unparseable_predictions"] += 1
            if latest["canonical_original_smiles"] == label:
                metrics["chemically_equal_predictions"] += 1
            else:
                metrics["chemically_corrected_predictions"] += 1
    total = metrics["verified_recognition_pairs"]
    report = {
        "review_events": len(records), "unique_images": len(by_image),
        "candidate_images": len(candidates), "conflicting_label_images": conflicts,
        "invalid_latest_label_images": invalid_labels,
        "verified_recognition_pairs": total,
        "chemically_equal_predictions": metrics["chemically_equal_predictions"],
        "chemically_corrected_predictions": metrics["chemically_corrected_predictions"],
        "unparseable_predictions": metrics["unparseable_predictions"],
        "reviewed_sample_exact_match": metrics["chemically_equal_predictions"] / total if total else None,
        "caveat": "Curated-sample agreement, not unbiased model accuracy. Resolve conflicting labels; independently review targets; group by molecule/scaffold and source before train/validation splitting. No split or training has been performed.",
    }
    return report, candidates


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("--outdir", type=Path, required=True)
    args = parser.parse_args()
    report, candidates = audit(args.archive)
    args.outdir.mkdir(parents=True, exist_ok=False)
    (args.outdir / "audit.json").write_text(json.dumps(report, indent=2))
    (args.outdir / "candidates.jsonl").write_text("".join(json.dumps(r) + "\n" for r in candidates))
    print(json.dumps(report, indent=2))
