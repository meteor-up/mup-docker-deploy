## 0.7.0 - Dec 18, 2026

- minimum node version is now Node 22
- Each server can have different volumes
- Add `app.noPort` option
- It's behavior when using the shared reverse proxy now matches how mup works for Meteor apps. When using the shared reverse proxy, the container will no longer be accessible directly outside of the server by default.
  - if load balancing is enabled, it will be accessible outside of the server so other nginx instances can reach it
  - when using load balancing with a private ip configured for the server, it will only be available over the private ip
- Fix crash if config doesn't have app.env
- Update remote image during deploy

## 0.6.0 - Nov 4, 2026

- minimum node version is now Node 18
- update dependencies

## 0.5.0 - June 26, 2024

- Support host vars

## 0.4.1 - April 20, 2022

- Update deps

## 0.4.0 - May 10, 2020

- Support private docker registries

## 0.3.0 - March 20, 2020

- Update babel config for compatibility with Meteor Up 1.5
- Fix crash when app.docker is undefined

## 0.2.0 - July 6, 2019

- Add `remote-image` app type
- Add `app.volumes` and `app.docker.imagePort` options

## 0.1.0 - April 3, 2018

- Deploy an app using a custom `Dockerfile`
