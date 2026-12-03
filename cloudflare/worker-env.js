export function syncProcessEnvironment(bindings, target = process.env) {
  if (!bindings || typeof bindings !== "object") return target;

  for (const [name, value] of Object.entries(bindings)) {
    if (typeof value === "string") target[name] = value;
  }

  return target;
}
