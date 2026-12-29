from pathlib import Path

try:
    import xlrd
except Exception:
    xlrd = None

try:
    from openpyxl import load_workbook
except Exception:
    load_workbook = None


def summarize(path):
    path = Path(path)
    print(f"Workbook: {path.name}")
    if path.suffix.lower() == '.xls':
        if xlrd is None:
            print("  xlrd is not installed; cannot read .xls")
            return
        book = xlrd.open_workbook(str(path))
        for name in book.sheet_names():
            sheet = book.sheet_by_name(name)
            print(f"  Sheet: {name} rows={sheet.nrows} cols={sheet.ncols}")
            for r in range(min(8, sheet.nrows)):
                print("   ", [sheet.cell_value(r, c) for c in range(sheet.ncols)])
    elif path.suffix.lower() == '.xlsx':
        if load_workbook is None:
            print("  openpyxl is not installed; cannot read .xlsx")
            return
        book = load_workbook(str(path), data_only=True)
        for name in book.sheetnames:
            sheet = book[name]
            print(f"  Sheet: {name} max_row={sheet.max_row} max_col={sheet.max_column}")
            for r in range(1, min(8, sheet.max_row) + 1):
                print("   ", [sheet.cell(row=r, column=c).value for c in range(1, sheet.max_column + 1)])
    else:
        print("  Unsupported extension")


if __name__ == "__main__":
    import sys
    targets = sys.argv[1:] or [
        r"D:\Aian\Dashboard\Current Stock - 28th Dec'26.xls",
        r"D:\Aian\Dashboard\Product List - 1st December.xlsx",
    ]
    for target in targets:
        summarize(target)
