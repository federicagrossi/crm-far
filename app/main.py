"""Avvio di verifica della web app CRM.

Uso:
    python main.py --screenshot prova.png
    python main.py --self-test prova.json

Non serve per usare il CRM: apre soltanto Chrome in modalità invisibile,
salva il risultato richiesto ed esce. Il lavoro è in main.js.
"""
import os
import subprocess
import sys


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    script = os.path.join(here, "main.js")
    try:
        return subprocess.call(["node", script] + sys.argv[1:])
    except FileNotFoundError:
        print("Node.js non trovato: serve per lo strumento di verifica.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
