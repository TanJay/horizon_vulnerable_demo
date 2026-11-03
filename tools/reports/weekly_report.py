"""Weekly shipment summary for the operations team.

Pulls shipments from the portal API and renders an HTML report.

    python weekly_report.py --config report.yaml --out out/weekly.html
"""
import argparse
import collections
import os
import sys

import requests
import yaml
from jinja2 import Environment, FileSystemLoader
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

HERE = os.path.dirname(os.path.abspath(__file__))


def load_config(path):
    with open(path) as fh:
        config = yaml.load(fh, Loader=yaml.FullLoader)
    config.setdefault("timeout_seconds", 10)
    return config


def make_session(token):
    retry = Retry(total=3, backoff_factor=0.5, status_forcelist=(502, 503, 504))
    session = requests.Session()
    session.mount("https://", HTTPAdapter(max_retries=retry))
    session.mount("http://", HTTPAdapter(max_retries=retry))
    session.headers["Authorization"] = "Bearer " + token
    return session


def fetch_shipments(session, base_url, timeout):
    response = session.get(base_url.rstrip("/") + "/api/shipments", timeout=timeout)
    response.raise_for_status()
    return response.json()


def summarise(shipments):
    by_status = collections.Counter(s.get("status", "unknown") for s in shipments)
    exceptions = [s for s in shipments if s.get("status") == "exception"]
    return {"total": len(shipments), "by_status": dict(by_status), "exceptions": exceptions}


def render(summary, title):
    env = Environment(loader=FileSystemLoader(os.path.join(HERE, "templates")))
    return env.get_template("weekly.html.j2").render(title=title, **summary)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--config", default=os.path.join(HERE, "report.yaml"))
    parser.add_argument("--out", default=os.path.join(HERE, "out", "weekly.html"))
    args = parser.parse_args(argv)

    config = load_config(args.config)
    token = os.environ.get("PORTAL_TOKEN")
    if not token:
        sys.exit("PORTAL_TOKEN is not set")

    session = make_session(token)
    shipments = fetch_shipments(session, config["portal_url"], config["timeout_seconds"])
    html = render(summarise(shipments), config.get("title", "Weekly shipments"))

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w") as fh:
        fh.write(html)
    print("wrote", args.out)


if __name__ == "__main__":
    main()
