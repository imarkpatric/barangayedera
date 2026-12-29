/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2522582908")

  // update field
  collection.fields.addAt(9, new Field({
    "help": "",
    "hidden": false,
    "id": "select3934387068",
    "maxSelect": 0,
    "name": "type_of_resident",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "Non-migrant",
      "Migrant",
      "Transient"
    ]
  }))

  // update field
  collection.fields.addAt(13, new Field({
    "autogeneratePattern": "",
    "help": "",
    "hidden": false,
    "id": "text2845785090",
    "max": 255,
    "min": 0,
    "name": "place_of_birth",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  // update field
  collection.fields.addAt(15, new Field({
    "help": "",
    "hidden": false,
    "id": "select4020398583",
    "maxSelect": 0,
    "name": "sex",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "Male",
      "Female"
    ]
  }))

  // update field
  collection.fields.addAt(17, new Field({
    "help": "",
    "hidden": false,
    "id": "select2618096159",
    "maxSelect": 0,
    "name": "civil_status",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "Single/Never Married",
      "Married",
      "Common Law/Live-in",
      "Widowed",
      "Divorced",
      "Separated",
      "Annulled",
      "Unknown"
    ]
  }))

  // update field
  collection.fields.addAt(42, new Field({
    "help": "",
    "hidden": false,
    "id": "select274068729",
    "maxSelect": 0,
    "name": "religion",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "Roman Catholic",
      "Islam",
      "Iglesia ni Cristo",
      "Christian",
      "Aglipayan Church",
      "Seventh-day Adventist",
      "Bible Baptist Church",
      "Jehovah's Witnesses",
      "Church of Jesus Christ of Latter-day Saints",
      "United Church of Christ in the Philippines",
      "Others (specify)"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2522582908")

  // update field
  collection.fields.addAt(9, new Field({
    "help": "",
    "hidden": false,
    "id": "select3934387068",
    "maxSelect": 0,
    "name": "type_of_resident",
    "presentable": false,
    "required": true,
    "system": false,
    "type": "select",
    "values": [
      "Non-migrant",
      "Migrant",
      "Transient"
    ]
  }))

  // update field
  collection.fields.addAt(13, new Field({
    "autogeneratePattern": "",
    "help": "",
    "hidden": false,
    "id": "text2845785090",
    "max": 255,
    "min": 0,
    "name": "place_of_birth",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": true,
    "system": false,
    "type": "text"
  }))

  // update field
  collection.fields.addAt(15, new Field({
    "help": "",
    "hidden": false,
    "id": "select4020398583",
    "maxSelect": 0,
    "name": "sex",
    "presentable": false,
    "required": true,
    "system": false,
    "type": "select",
    "values": [
      "Male",
      "Female"
    ]
  }))

  // update field
  collection.fields.addAt(17, new Field({
    "help": "",
    "hidden": false,
    "id": "select2618096159",
    "maxSelect": 0,
    "name": "civil_status",
    "presentable": false,
    "required": true,
    "system": false,
    "type": "select",
    "values": [
      "Single/Never Married",
      "Married",
      "Common Law/Live-in",
      "Widowed",
      "Divorced",
      "Separated",
      "Annulled",
      "Unknown"
    ]
  }))

  // update field
  collection.fields.addAt(42, new Field({
    "help": "",
    "hidden": false,
    "id": "select274068729",
    "maxSelect": 0,
    "name": "religion",
    "presentable": false,
    "required": true,
    "system": false,
    "type": "select",
    "values": [
      "Roman Catholic",
      "Islam",
      "Iglesia ni Cristo",
      "Christian",
      "Aglipayan Church",
      "Seventh-day Adventist",
      "Bible Baptist Church",
      "Jehovah's Witnesses",
      "Church of Jesus Christ of Latter-day Saints",
      "United Church of Christ in the Philippines",
      "Others (specify)"
    ]
  }))

  return app.save(collection)
})
