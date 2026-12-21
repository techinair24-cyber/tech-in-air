INSERT INTO public.service_categories (slug, name, description, status, sort_order)
VALUES
  ('business-solutions', 'Business Solutions', 'Business websites, applications, e-commerce and automation services.', 'published', 1),
  ('academic-solutions', 'Academic Solutions', 'Academic project development and technical support services.', 'published', 2)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.services (
  category_id, slug, name, short_description, description, features, faqs, details, status, enabled, sort_order
)
SELECT category.id, item.slug, item.name, item.short_description, item.description,
  item.features::jsonb, item.faqs::jsonb, item.details::jsonb, 'published', true, item.sort_order
FROM public.service_categories AS category
JOIN (VALUES
  (
    'business-solutions', 'business-website', 'Business / Shop Website Development',
    'Professional websites for shops, restaurants, clinics and service businesses.',
    'Build a clear, responsive online presence that presents your business, products or services and makes it easy for customers to contact you.',
    '["Responsive design","WhatsApp contact","Service or product showcase","Basic SEO metadata","Deployment assistance"]',
    '[["What do I need before development starts?","Provide your business details, logo or brand assets, preferred content and images where available."],["Can additional pages be added?","Yes. Additional pages can be included through a custom quotation."],["Is hosting included?","Hosting and domain costs are additional unless specifically included in the approved quotation."]]',
    '{"icon":"store","targetCustomers":["Local shops","Restaurants","Small businesses","Clinics","Service providers","Startups","Professional organizations"],"process":["Requirement discussion","Content and design planning","Responsive development","Review and revisions","Deployment"],"previews":[{"title":"Retail Shop","label":"Retail concept"},{"title":"Restaurant","label":"Restaurant concept"},{"title":"Professional Services","label":"Professional concept"}],"relatedServices":["portfolio-website","website-maintenance"]}',
    1
  ),
  (
    'business-solutions', 'portfolio-website', 'Portfolio Website Development',
    'Personal portfolio sites for students, freelancers, designers and professionals.',
    'Present skills, experience and project work in a polished portfolio that is easy to share and optimized for common devices.',
    '["Project showcase","Responsive layout","Social links","Resume link","Basic SEO metadata"]',
    '[["Can I update projects later?","Project updates can be discussed through website maintenance or a future update quotation."],["Can a resume be linked?","Yes. The professional portfolio supports a resume or profile link."],["Can my portfolio include video or photography?","Supported media formats and hosting needs are confirmed in the quotation."]]',
    '{"icon":"user","targetCustomers":["Students","Freelancers","Job seekers","Photographers","Designers","Professionals"],"process":["Profile and project review","Portfolio structure","Visual design","Responsive implementation","Launch support"],"previews":[{"title":"Developer Portfolio","label":"Developer concept"},{"title":"Designer Portfolio","label":"Designer concept"},{"title":"Photographer Portfolio","label":"Photography concept"}],"relatedServices":["business-website","website-maintenance"]}',
    2
  ),
  (
    'business-solutions', 'ecommerce', 'E-Commerce Website Development',
    'Catalogues and shopping systems for retail and product-based businesses.',
    'Choose a practical online store format, from a WhatsApp-based product catalogue to a configured shopping and order management solution.',
    '["Responsive storefront","Product categories","Cart and checkout options","Order management","Deployment assistance"]',
    '[["Is payment gateway setup included?","Integration setup is included where specified. Gateway activation and fees depend on the provider and customer eligibility."],["Can I manage products?","Product management is available in the Business Store and Advanced Store packages."],["Does Starter Store support checkout?","No. Starter Store is a WhatsApp-based catalogue, not an automated checkout system."]]',
    '{"icon":"cart","targetCustomers":["Fashion stores","Mobile accessory shops","Gift shops","General retailers","Product businesses"],"process":["Store requirement review","Catalogue planning","Storefront development","Payment or WhatsApp setup","Testing and launch"],"previews":[{"title":"Fashion Store","label":"Fashion storefront concept"},{"title":"Mobile Accessories","label":"Accessories concept"},{"title":"General Retail","label":"Retail storefront concept"}],"relatedServices":["business-website","business-automation"]}',
    3
  ),
  (
    'business-solutions', 'android-development', 'Android Application Development',
    'Branded Android apps for businesses, shops, startups and organizations.',
    'Create a mobile application for business information, customer services, retail workflows or organization operations with a scope matched to real requirements.',
    '["Custom branding","Basic navigation","Contact and WhatsApp","Firebase or database options","APK or AAB delivery"]',
    '[["Do you publish the app?","Publishing assistance is included in the Advanced package scope; account and third-party fees are separate."],["Is an iOS version included?","No. These packages are scoped for Android only."],["Can I request custom features?","Yes. Features outside the package scope can be specified and quoted separately."]]',
    '{"icon":"android","targetCustomers":["Small businesses","Retail shops","Startups","Service providers","Entrepreneurs","Organizations"],"process":["App purpose and screen review","Wireframe and flow planning","Interface implementation","Integration and testing","Delivery or publishing assistance"],"previews":[{"title":"Business App","label":"Business app concept"},{"title":"Shopping App","label":"Shopping app concept"},{"title":"Service Booking","label":"Booking app concept"}],"relatedServices":["ecommerce","business-automation"]}',
    4
  ),
  (
    'business-solutions', 'business-automation', 'Business Automation Solutions',
    'Automate repetitive workflows, data handling, reports and notifications.',
    'Improve business efficiency by connecting practical workflows, spreadsheets, databases and APIs while keeping the scope aligned with real operational needs.',
    '["Workflow setup","Spreadsheet integration","Automated reports","Notifications","API integrations"]',
    '[["What tools can be integrated?","Integrations depend on technical compatibility and available APIs or exports."],["Can existing spreadsheets be used?","Yes. Spreadsheet-based workflows can be considered where applicable."],["Does automation guarantee savings?","No. A suitable workflow can reduce manual effort, but savings depend on the real process and implementation."]]',
    '{"icon":"automation","targetCustomers":["Small businesses","Retail operations","Service teams","Startups","Administrators","Organizations"],"process":["Workflow discovery","Tool and data mapping","Automation implementation","Testing and review","Configured handover"],"previews":[{"title":"Enquiry Workflow","label":"Workflow diagram concept"},{"title":"Operations Dashboard","label":"Dashboard concept"},{"title":"Reporting Flow","label":"Reporting concept"}],"relatedServices":["android-development","ecommerce"]}',
    5
  ),
  (
    'business-solutions', 'website-maintenance', 'Website Maintenance',
    'Ongoing health checks, updates and technical support for compatible websites.',
    'Maintain an existing Tech In Air or third-party website with practical update, monitoring and technical support services, subject to technical compatibility.',
    '["Health checks","Content updates","Broken-link checks","Monitoring","Priority support"]',
    '[["Can you maintain a third-party website?","Yes, subject to access, platform, code and technical compatibility."],["Are major changes included?","No. Major redesigns, new features and redevelopment require a separate quotation."],["Are hosting and plugins included?","No, unless explicitly included. They are normally charged separately."]]',
    '{"icon":"maintenance","targetCustomers":["Business websites","Shop websites","Portfolio websites","Organizations","Existing third-party websites"],"process":["Compatibility review","Maintenance scope agreement","Scheduled checks","Approved update work","Monthly status review"],"previews":[{"title":"Website Health","label":"Monitoring dashboard concept"},{"title":"Update Requests","label":"Update tracking concept"},{"title":"Performance Review","label":"Performance dashboard concept"}],"relatedServices":["business-website","ecommerce"]}',
    6
  )
) AS item(category_slug, slug, name, short_description, description, features, faqs, details, sort_order)
  ON category.slug = item.category_slug
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.service_packages (
  service_id, slug, name, pricing_type, price_minor, billing_interval, features, limitations, status, available, sort_order
)
SELECT service.id, item.slug, item.name, item.pricing_type, item.price_minor, item.billing_interval,
  item.features::jsonb, item.limitations::jsonb, 'published', true, item.sort_order
FROM public.services AS service
JOIN (VALUES
  ('business-website','starter','Starter Business Website','fixed',399900::bigint,NULL::text,'["Up to 4 pages","Responsive website","Business information","Services or product showcase","WhatsApp contact button","Contact information","Basic SEO metadata","Basic deployment assistance"]','[]',1),
  ('business-website','professional','Professional Business Website','fixed',699900::bigint,NULL::text,'["Up to 7 pages","Customized visual design","Services or product gallery","Contact enquiry form","WhatsApp integration","Social media integration","Basic SEO metadata","Deployment assistance"]','[]',2),
  ('portfolio-website','starter','Starter Portfolio','fixed',199900::bigint,NULL::text,'["Single-page responsive portfolio","About section","Skills and services","Project showcase","Contact information","Social media links"]','[]',1),
  ('portfolio-website','professional','Professional Portfolio','fixed',399900::bigint,NULL::text,'["Up to 4 pages","Customized visual design","Expanded project gallery","Resume or profile link","Contact section","Basic SEO metadata","Deployment assistance"]','[]',2),
  ('ecommerce','starter','Starter Store','fixed',399900::bigint,NULL::text,'["Up to 20 products","Responsive storefront","Product categories","Product information","WhatsApp ordering","About and contact sections","Basic deployment assistance"]','["This package is a WhatsApp-based product catalogue, not a complete automated checkout system."]',1),
  ('ecommerce','business','Business Store','fixed',1199900::bigint,NULL::text,'["Up to 100 products","Responsive storefront","Shopping cart","Defined checkout flow","Basic admin dashboard","Order management","Cash on delivery support","Payment gateway integration setup"]','[]',2),
  ('ecommerce','advanced','Advanced Store','starting',2499900::bigint,NULL::text,'["Customized storefront","Advanced admin dashboard","Inventory management","Customer accounts","Order tracking","Discount and coupon functionality","Reporting features"]','["Advanced functionality must be finalized through a custom quotation.","Payment gateway activation depends on provider approval and customer eligibility."]',3),
  ('android-development','starter','Starter Android App','starting',799900::bigint,NULL::text,'["Up to 5 basic screens","Customized app branding","Basic navigation","Business information","Contact and WhatsApp integration","Basic local data storage where required","APK delivery"]','[]',1),
  ('android-development','professional','Professional Android App','starting',1499900::bigint,NULL::text,'["Up to 10 screens","Customized application interface","User authentication","Basic backend or Firebase integration","Database integration","Basic notification functionality","APK and AAB delivery"]','[]',2),
  ('android-development','advanced','Advanced Android App','starting',2999900::bigint,NULL::text,'["Customized business application","Advanced authentication","API integrations","Admin management functionality","Payment integration where applicable","Advanced database functionality","Notification system","Play Store publishing assistance"]','["Advanced functionality must be finalized through a custom quotation.","Google Play developer account fees and third-party charges are not included in the base package."]',3),
  ('business-automation','starter','Starter Automation','starting',499900::bigint,NULL::text,'["One basic business workflow","Data entry automation","Spreadsheet integration where applicable","Basic automated report generation","Customized workflow setup"]','[]',1),
  ('business-automation','professional','Professional Automation','starting',999900::bigint,NULL::text,'["Multiple connected workflows","Customer enquiry management","Automated notifications","Data management","Report generation","API integrations where applicable"]','[]',2),
  ('business-automation','advanced','Advanced Automation','starting',1999900::bigint,NULL::text,'["Customized automation platform","Business dashboard","Advanced workflow integrations","Database connectivity","AI-assisted functionality where appropriate","Role-based access where required","Customized reporting"]','["Final scope depends on business requirements, software integrations and workflow complexity.","This is not presented as fully autonomous AI or a guarantee of financial savings."]',3),
  ('website-maintenance','basic','Basic Maintenance','recurring',99900::bigint,'month','["Basic website health checks","Up to 2 minor content update requests per month","Basic broken-link checks","Basic technical support"]','[]',1),
  ('website-maintenance','professional','Professional Maintenance','recurring',249900::bigint,'month','["Up to 5 minor content update requests per month","Website health monitoring","Dependency and security update assistance where applicable","Backup assistance where supported","Basic performance checks","Priority over Basic Maintenance requests"]','[]',2),
  ('website-maintenance','advanced','Advanced Maintenance','recurring',499900::bigint,'month','["Customized maintenance agreement","Regular website monitoring","Advanced troubleshooting","Performance optimization assistance","Backup management where supported","Customized monthly update allowance","Priority technical support"]','["Maintenance does not include major redesigns, new features or complete redevelopment.","Hosting, domain renewal, premium plugins and third-party subscriptions are charged separately unless included in the quotation."]',3)
) AS item(service_slug, slug, name, pricing_type, price_minor, billing_interval, features, limitations, sort_order)
  ON service.slug = item.service_slug
ON CONFLICT (service_id, slug) DO NOTHING;

INSERT INTO public.services (category_id, slug, name, short_description, description, status, enabled, sort_order)
SELECT category.id, item.slug, item.name, item.description, item.description, 'published', true, item.sort_order
FROM public.service_categories AS category
JOIN (VALUES
  ('academic-1', 'Project Development', 'Complete development support for software, AI/ML, IoT and embedded technology projects.', 1),
  ('academic-2', 'Project Explanation', 'Clear technical explanations to help understand the architecture, implementation and working of the project.', 2),
  ('academic-3', 'Documentation & Report', 'Professional project documentation and technical reports prepared around the developed system.', 3),
  ('academic-4', 'PPT & Presentation', 'Professional project presentation material designed for project reviews, demonstrations and academic presentations.', 4),
  ('academic-5', 'Project Demo', 'Demonstration support to present the working project clearly and confidently.', 5),
  ('academic-6', 'Hardware Setup', 'Hardware integration and setup support for IoT, embedded and electronics-based projects.', 6)
) AS item(slug, name, description, sort_order)
  ON category.slug = 'academic-solutions'
ON CONFLICT (slug) DO NOTHING;
