"use strict";

const SYSTEM_FIELDS = [
  "id",
  "documentId",
  "createdAt",
  "updatedAt",
  "publishedAt",
  "locale",
  "localizations",
  "createdBy",
  "updatedBy",
];

const attributesOf = (strapi, componentUid) =>
  strapi.components[componentUid].attributes;

// Populates every component, dynamic zone, relation and media field, at any depth
const buildPopulate = (strapi, attributes) =>
  Object.fromEntries(
    Object.entries(attributes)
      .filter(([name]) => !SYSTEM_FIELDS.includes(name))
      .flatMap(([name, attribute]) => {
        if (attribute.type === "component") {
          const populate = buildPopulate(
            strapi,
            attributesOf(strapi, attribute.component),
          );
          return [[name, { populate }]];
        }
        if (attribute.type === "dynamiczone") {
          const on = Object.fromEntries(
            attribute.components.map((uid) => [
              uid,
              { populate: buildPopulate(strapi, attributesOf(strapi, uid)) },
            ]),
          );
          return [[name, { on }]];
        }
        if (["relation", "media"].includes(attribute.type)) {
          return [[name, true]];
        }
        return [];
      }),
  );

const isEmpty = (value) =>
  value === null || value === undefined || value === "";

// Turns read data into data the Document Service can write: no ids, relations as documentIds.
// Empty required fields are reported, and filled with the schema default if there is one.
const toWriteData = (strapi, attributes, data, emptyRequired, path = "") =>
  Object.fromEntries(
    Object.entries(data ?? {})
      .filter(([name]) => attributes[name] && !SYSTEM_FIELDS.includes(name))
      .map(([name, value]) => {
        const attribute = attributes[name];
        const field = `${path}${name}`;
        if (isEmpty(value)) {
          if (attribute.required) {
            emptyRequired.push({
              field,
              filledWith: attribute.default ?? null,
            });
          }
          return [
            name,
            attribute.required ? (attribute.default ?? value) : value,
          ];
        }
        if (attribute.type === "component") {
          const convert = (item) =>
            toWriteData(
              strapi,
              attributesOf(strapi, attribute.component),
              item,
              emptyRequired,
              `${field}.`,
            );
          return [
            name,
            attribute.repeatable ? value.map(convert) : convert(value),
          ];
        }
        if (attribute.type === "dynamiczone") {
          return [
            name,
            value.map(({ __component, ...item }) => ({
              __component,
              ...toWriteData(
                strapi,
                attributesOf(strapi, __component),
                item,
                emptyRequired,
                `${field}.${__component}.`,
              ),
            })),
          ];
        }
        if (attribute.type === "relation") {
          return [
            name,
            Array.isArray(value)
              ? value.map(({ documentId }) => documentId)
              : value.documentId,
          ];
        }
        if (attribute.type === "media") {
          return [
            name,
            Array.isArray(value) ? value.map(({ id }) => id) : value.id,
          ];
        }
        return [name, value];
      }),
  );

module.exports = { buildPopulate, toWriteData };
