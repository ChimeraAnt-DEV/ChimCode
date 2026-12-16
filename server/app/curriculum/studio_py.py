"""Python studio builds with a safe console preview."""
from __future__ import annotations

from .schema import Lesson, contains
from .studio_common import PY_BLANK, lesson as _l

LESSONS: list[Lesson] = [
    _l(
        id="studio-py-receipt",
        title="Build a receipt printer",
        concept="Variables, arithmetic, f-string formatting",
        level="beginner",
        language="python",
        track="foundations",
        rank="explorer",
        preview="console",
        minutes=12,
        project="Receipt printer",
        skills=["python", "variables", "strings"],
        teach=[
            "A variable is a name for a value: price = 12.5. Reusing names is how programs stay readable.",
            "An f-string inserts values into text: f\"{quantity} items\". Expressions inside the braces are evaluated first.",
            "Format money with a spec: {total:.2f} rounds to two decimal places.",
        ],
        example='price = 4.5\nprint(f"One item costs ${price:.2f}")',
        build="Print a receipt for three items. Compute a subtotal, add 8% tax, and print each line with two decimal places.",
        starter='price = 12.5\nquantity = 3\ntax_rate = 0.08\n\n# Compute the subtotal and total, then print the receipt\n',
        checks=[
            contains('f"', "Use an f-string for the output."),
            contains("print(", "Print the receipt lines."),
            contains("*", "Multiply price by quantity."),
            contains(":.2f", "Format money to two decimal places."),
            contains("tax_rate", "Use the tax_rate variable."),
        ],
        hints=[
            "subtotal = price * quantity",
            "total = subtotal + subtotal * tax_rate",
            "Print subtotal and total with f\"... ${value:.2f}\".",
        ],
        challenge="Rebuild the receipt from memory, then add a discount that applies before tax.",
        challenge_starter=PY_BLANK,
        solution="""price = 12.5
quantity = 3
tax_rate = 0.08
subtotal = price * quantity
total = subtotal + subtotal * tax_rate
print(f"{quantity} items at ${price:.2f} each")
print(f"Subtotal: ${subtotal:.2f}")
print(f"Total with tax: ${total:.2f}")""",
        tags=["studio", "python", "basics"],
    ),
    _l(
        id="studio-py-grade",
        title="Build a grade calculator",
        concept="if/elif/else, boolean logic",
        level="beginner",
        language="python",
        track="foundations",
        rank="apprentice",
        preview="console",
        minutes=14,
        project="Grade calculator",
        skills=["python", "conditionals"],
        teach=[
            "if runs a block only when its condition is True. elif checks another condition. else catches the rest.",
            "and means both sides must be true. or means at least one must be true.",
            "Python uses indentation for blocks. Four spaces is the convention.",
        ],
        example='if score >= 90:\n    grade = "A"\nelse:\n    grade = "B"',
        build="Decide a grade from a score and an attendance rate. Require both for an A or B, otherwise print a review message.",
        starter='score = 87\nattendance = 0.92\n\n# Decide the grade and print it\n',
        checks=[
            contains("if ", "Use an if statement."),
            contains("elif", "Add an elif branch."),
            contains("else", "Add an else branch."),
            contains("and", "Require two conditions with and."),
            contains("print(", "Print the result."),
        ],
        hints=[
            "An A needs score >= 90 and attendance >= 0.9.",
            "A B needs score >= 80 and attendance >= 0.8.",
            "Store the grade in a variable, then print it once.",
        ],
        challenge="Rebuild the calculator from memory, then add a C band and a message for missing attendance.",
        challenge_starter=PY_BLANK,
        solution="""score = 87
attendance = 0.92
if score >= 90 and attendance >= 0.9:
    grade = "A"
elif score >= 80 and attendance >= 0.8:
    grade = "B"
else:
    grade = "Needs review"
print(f"Score {score}: {grade}")""",
        tags=["studio", "python", "logic"],
    ),
    _l(
        id="studio-py-inventory",
        title="Build an inventory report",
        concept="Dictionaries, loops, accumulators",
        level="intermediate",
        language="python",
        track="builder",
        rank="builder",
        preview="console",
        minutes=18,
        project="Inventory report",
        skills=["python", "dicts", "loops"],
        teach=[
            "A dict maps a key to a value: stock = {\"mouse\": 12}. .items() gives key, value pairs.",
            "A for loop visits each pair in order. The loop body is indented.",
            "An accumulator starts at zero and grows inside the loop. That is how one pass computes a total.",
        ],
        example='for name, count in stock.items():\n    print(name, count)',
        build="Print a reorder report for stock below five. Count how many products need attention and print the total at the end.",
        starter='stock = {"keyboard": 4, "mouse": 12, "monitor": 2, "cable": 9}\nlow = 0\n\n# Loop, report low stock, and print the count\n',
        checks=[
            contains("for ", "Use a for loop."),
            contains(".items()", "Iterate the dictionary with .items()."),
            contains("if ", "Check each count with an if."),
            contains("+=", "Accumulate the low-stock count."),
            contains("print(", "Print the report."),
        ],
        hints=[
            "Loop with for name, count in stock.items():",
            "If count < 5, increment low and print a reorder line.",
            "After the loop, print the total number of products that need attention.",
        ],
        challenge="Rebuild the report from memory, then add the total units on hand.",
        challenge_starter=PY_BLANK,
        solution="""stock = {"keyboard": 4, "mouse": 12, "monitor": 2, "cable": 9}
low = 0
for name, count in stock.items():
    if count < 5:
        low += 1
        print(f"Reorder {name}: only {count} left")
print(f"{low} products need attention")""",
        tags=["studio", "python", "dicts"],
    ),
    _l(
        id="studio-py-functions",
        title="Build a pricing toolkit",
        concept="Functions, defaults, return values",
        level="intermediate",
        language="python",
        track="builder",
        rank="builder",
        preview="console",
        minutes=18,
        project="Pricing toolkit",
        skills=["python", "functions"],
        teach=[
            "def names a function. The body runs when you call it, not when you define it.",
            "A default argument makes a parameter optional: def price(amount, currency=\"USD\").",
            "return hands a value back to the caller. print only shows it; it does not return it.",
        ],
        example='def double(n):\n    return n * 2\nprint(double(4))',
        build="Write two functions: one formats a price with a default currency, one applies a percentage discount. Use both and print the result.",
        starter='def format_price(amount, currency="USD"):\n    pass\n\ndef apply_discount(amount, percent=10):\n    pass\n\n# Call both functions and print the final price\n',
        checks=[
            contains("def ", "Define at least one function."),
            contains("return", "Return values from the functions."),
            contains("=", "Use variables for the inputs and result."),
            contains("print(", "Print the final price."),
            contains('currency="USD"', "Give the currency parameter a default."),
        ],
        hints=[
            "format_price should return f\"{currency} {amount:.2f}\".",
            "apply_discount should return amount * (1 - percent / 100).",
            "Set a base price, apply a 15 percent discount, then print the formatted result.",
        ],
        challenge="Rebuild the toolkit from memory, then add a bulk discount that only applies above a threshold.",
        challenge_starter=PY_BLANK,
        solution="""def format_price(amount, currency="USD"):
    return f"{currency} {amount:.2f}"

def apply_discount(amount, percent=10):
    return amount * (1 - percent / 100)

base = 49.99
final = apply_discount(base, 15)
print(format_price(final))""",
        tags=["studio", "python", "functions"],
    ),
    _l(
        id="studio-py-orders",
        title="Build an order analyser",
        concept="Lists of dicts, sorting, aggregation",
        level="advanced",
        language="python",
        track="professional",
        rank="engineer",
        preview="console",
        minutes=24,
        project="Order analyser",
        skills=["python", "data", "sorting"],
        teach=[
            "Real data is often a list of dicts: one dict per record.",
            "sorted(rows, key=...) returns a new list. reverse=True puts the largest first.",
            "A lambda is a tiny inline function. key=lambda row: row[\"total\"] tells sorted what to compare.",
        ],
        example='rows = [{"total": 5}, {"total": 9}]\nprint(sorted(rows, key=lambda r: r["total"], reverse=True))',
        build="Sort three orders by total, print each order, and print the total revenue. Use sorted, a key lambda, and an accumulator.",
        starter='orders = [\n    {"id": 1, "total": 42.5},\n    {"id": 2, "total": 118.0},\n    {"id": 3, "total": 17.25},\n]\n\n# Sort, print each order, and total the revenue\n',
        checks=[
            contains("sorted(", "Sort the orders with sorted()."),
            contains("key=", "Sort with a key function."),
            contains("lambda", "Use a lambda for the key."),
            contains("for ", "Loop over the sorted orders."),
            contains("print(", "Print the report."),
        ],
        hints=[
            "top = sorted(orders, key=lambda order: order[\"total\"], reverse=True)",
            "Start revenue = 0 before the loop.",
            "Inside the loop, add order[\"total\"] to revenue and print the line.",
        ],
        challenge="Rebuild the analyser from memory, then group revenue by order id parity.",
        challenge_starter=PY_BLANK,
        solution="""orders = [
    {"id": 1, "total": 42.5},
    {"id": 2, "total": 118.0},
    {"id": 3, "total": 17.25},
]
top = sorted(orders, key=lambda order: order["total"], reverse=True)
revenue = 0
for order in top:
    revenue += order["total"]
    print(f"Order {order['id']}: ${order['total']:.2f}")
print(f"Revenue: ${revenue:.2f}")""",
        tags=["studio", "python", "data"],
    ),
    _l(
        id="studio-py-account",
        title="Build an account class",
        concept="Classes, methods, __str__",
        level="advanced",
        language="python",
        track="professional",
        rank="architect",
        preview="console",
        minutes=26,
        project="Account class",
        skills=["python", "classes", "objects"],
        teach=[
            "A class is a blueprint. __init__ runs when you create an object and stores its data on self.",
            "A method is a function inside a class. self is the object it was called on.",
            "__str__ controls what print(object) shows. Without it you get a memory address.",
        ],
        example='class Box:\n    def __init__(self, value):\n        self.value = value',
        build="Build an Account class with an owner, a balance, a deposit method, and a readable __str__. Create two accounts, deposit into one, and print both.",
        starter='class Account:\n    # Add __init__, deposit, and __str__\n    pass\n\n# Create two accounts, deposit, and print them\n',
        checks=[
            contains("class ", "Define a class."),
            contains("def __init__", "Add an __init__ method."),
            contains("self.", "Store data on self."),
            contains("def ", "Add at least one more method."),
            contains("print(", "Print the accounts."),
        ],
        hints=[
            "def __init__(self, owner, balance=0): sets self.owner and self.balance.",
            "deposit(self, amount) adds to self.balance and returns the new balance.",
            "__str__ should return f\"{self.owner}: ${self.balance:.2f}\".",
        ],
        challenge="Rebuild the class from memory, then add a withdraw method that refuses to go below zero.",
        challenge_starter=PY_BLANK,
        solution="""class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance

    def deposit(self, amount):
        self.balance += amount
        return self.balance

    def __str__(self):
        return f"{self.owner}: ${self.balance:.2f}"

accounts = [Account("Ada", 120), Account("Grace")]
accounts[1].deposit(75)
for account in accounts:
    print(account)""",
        tags=["studio", "python", "classes"],
    ),
]
