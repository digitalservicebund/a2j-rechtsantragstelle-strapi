module.exports = ({ env }) => {
  const uploadBucket = `${env("OBS_BUCKET_NAME")}.${env("OBS_ENDPOINT")}`;

  return [
    "strapi::errors",
    "strapi::cors",
    "strapi::poweredBy",
    "strapi::logger",
    "strapi::query",
    "strapi::body",
    "strapi::session",
    "strapi::favicon",
    "strapi::public",
    // extend default security config as described here:
    // https://market.strapi.io/providers/@strapi-provider-upload-aws-s3
    {
      name: "strapi::security",
      config: {
        contentSecurityPolicy: {
          useDefaults: true,
          directives: {
            "connect-src": [
              "'self'",
              "https:",
              "ws://localhost:5173/",
              "http://localhost:5173/",
            ],
            "img-src": [
              "'self'",
              "data:",
              "blob:",
              "market-assets.strapi.io",
              // allow display of image thumbnail previews
              uploadBucket,
            ],
            "media-src": [
              "'self'",
              "data:",
              "blob:",
              "market-assets.strapi.io",
              // allow display of media thumbnail previews
              uploadBucket,
            ],
            upgradeInsecureRequests: null,
          },
        },
      },
    },
    // Limit request body size to 512MB for file uploads, form data, JSON, and text
    // https://strapi.io/blog/strapi-upload-large-files-size-limit
    {
      name: "strapi::body",
      config: {
        formLimit: "512mb", // form body
        jsonLimit: "512mb", // JSON body
        textLimit: "512mb", // text body
        formidable: {
          maxFileSize: 512 * 1024 * 1024, // bytes: this is the one for files
        },
      },
    },
  ];
};
