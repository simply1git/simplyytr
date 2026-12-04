#!/usr/bin/env python3
"""
SIMPLYYTR 2.1 — Raw Podcast Viral Short Renderer (Robert Greene & Raj Shamani)
Executes the true 10/10 forensic multi-cam portrait short.
"""

import os
import sys

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
SCRIPTS_DIR = os.path.join(REPO_ROOT, "scratch", "shorts-pipeline", "scripts")
if SCRIPTS_DIR not in sys.path:
    sys.path.insert(0, SCRIPTS_DIR)

from render_10outof10_robert_greene import main

if __name__ == "__main__":
    main()
