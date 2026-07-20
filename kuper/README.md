# Historical Kuper artifacts

`kuper/data/` is an archived raw export. It is useful only as an emergency URL
seed for the current exporter, never as an ingest or nutrition source.

The former `kuper/scripts` and generic bulk runners were removed because they
depended on paths that disappeared during the move and could silently produce
incomplete data. Use the only supported commands from the repository root:

```powershell
python -m Korotko.build_catalog
python -m Korotko.fetch_all --help
python -m Korotko.validate_export --strict
```

Compatibility entry points in `kuper/tools/*korotko*.py` forward to the
corresponding `Korotko` module.
