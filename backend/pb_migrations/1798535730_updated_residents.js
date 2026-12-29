/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2522582908")

  // update field
  collection.fields.addAt(40, new Field({
    "help": "",
    "hidden": false,
    "id": "select2328202096",
    "maxSelect": 0,
    "name": "nationality",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "Filipino Citizen",
      "Dual Citizen",
      "Foreign Citizen",
      "No Citizenship"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2522582908")

  // update field
  collection.fields.addAt(40, new Field({
    "help": "",
    "hidden": false,
    "id": "select2328202096",
    "maxSelect": 0,
    "name": "nationality",
    "presentable": false,
    "required": true,
    "system": false,
    "type": "select",
    "values": [
      "Filipino Citizen",
      "Dual Citizen",
      "Foreign Citizen",
      "No Citizenship"
    ]
  }))

  return app.save(collection)
})
