---
layout: page
permalink: /blog/
title: Blog
description: Notes on probability, machine learning, and the ideas behind my research.
nav: true
nav_order: 3
---

{% assign research_posts = site.posts | where_exp: 'post', "post.categories contains 'research'" %}

{% for post in research_posts %}

## [{{ post.title }}]({{ post.url | relative_url }})

{{ post.date | date: '%B %d, %Y' }} · {{ post.content | strip_html | number_of_words | divided_by: 180 | plus: 1 }} min read

{{ post.description }}

[Read the post →]({{ post.url | relative_url }})

{% unless forloop.last %}

---

{% endunless %}
{% endfor %}
