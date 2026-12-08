# How to write each diagram type

<!-- Read by tools/gallery.mjs: each "## <type id> ..." section below is the "How to write it" part of the page of each type it names, docs/types/<id>.md. Its links are relative to docs/types/. The shared fields (the element envelope, typed views, UmlPresent, shared UML props) are on docs/api/typed-diagrams.md. -->

## uml-class

`diagram: 'uml.class'`.

| Type | Values |
|---|---|
| `UmlClassElementType` | `uml.Class`, `uml.Interface`, `uml.Enumeration`, `uml.DataType`, `uml.PrimitiveType`, `uml.Package`, `uml.Comment` |
| `UmlClassMemberType` | `uml.Property`, `uml.Operation`, `uml.EnumerationLiteral` |
| `UmlClassLineType` | `uml.Association`, `uml.Generalization`, `uml.InterfaceRealization`, `uml.Dependency`, `uml.CommentLink` (from client to supplier) |
| `UmlClassifierProps` | `isAbstract`, `stereotypes`; on a `uml.Class`, `associationClass`: the id of the `uml.Association` it is the association class of, drawn joined to the middle of that line by a dashed line |
| `UmlPropertyProps` | `visibility`, `valueType`, `multiplicity`, `default`, `isStatic`, `isDerived`, `stereotypes`: `+ {static} /total: Money [1] = 0` as fields |
| `UmlOperationProps` | `visibility`, `parameters` (`name`, `valueType`, `direction`), `returnType`, `isStatic`, `isAbstract`, `stereotypes` |
| `UmlLineProps` | `ends.from` and `ends.to`, each a `UmlAssociationEnd`; `stereotypes` |
| `UmlAssociationEnd` | `role`, `multiplicity` (`1`, `*`, `n..m`, `n..*`), `aggregation` (`none`, `shared`, `composite`), `navigable` |

## uml-object

`diagram: 'uml.object'`.

| Type | Values |
|---|---|
| `UmlObjectElementType` | `uml.InstanceSpecification`, `uml.Package`, `uml.Comment` |
| `UmlObjectMemberType` | `uml.Slot` |
| `UmlObjectLineType` | `uml.Link`, `uml.CommentLink` |
| `UmlInstanceProps` | `classifier` (by name or qualified name, as text), `stereotypes` |
| `UmlSlotProps` | `value`, as text |
| `UmlLinkProps` | `association`, the roles at `ends.from` and `ends.to`, `stereotypes` |

## uml-package

`diagram: 'uml.package'`.

| Type | Values |
|---|---|
| `UmlPackageElementType` | `uml.Package`, `uml.Class`, `uml.Interface`, `uml.Enumeration`, `uml.DataType`, `uml.PrimitiveType`, `uml.Comment` |
| `UmlPackageLineType` | `uml.PackageImport`, `uml.PackageMerge`, `uml.Dependency`, `uml.CommentLink` |
| `UmlPackageImportProps` | `visibility`: `public` (drawn «import», the default) or `private` («access») |

## uml-sequence

`diagram: 'uml.sequence'`. Lifelines are listed left to right in `nodeIds`; messages and interaction uses are inline in the view's `edges`, in time order; combined fragments are in the view's `fragments`, each with its operands as `members`.

| Type | Values |
|---|---|
| `UmlSequenceElementType` | `uml.Lifeline`, `uml.InteractionUse`, `uml.CombinedFragment` |
| `UmlSequenceMemberType` | `uml.InteractionOperand` (its `label` the guard) |
| `UmlSequenceLineType` | `uml.Message` |
| `UmlLifelineProps` | `represents` (drawn `name : Type`), `stereotypes` (`actor` draws «actor») |
| `UmlMessageSort` | `call` (the default), `async`, `reply`, `create`, `delete` |
| `UmlMessageProps` | `sort`, `replyTo` (the call a reply answers), `stereotypes` |
| `UmlInteractionUseProps` | `covers` (lifeline ids), `refersTo` (a view) |
| `UmlInteractionOperator` | `alt`, `opt`, `loop`, `par`, `break` |
| `UmlCombinedFragmentProps` | `operator` |

## uml-communication

`diagram: 'uml.communication'`. The view's `edges` lists connectors, then messages in order; message numbers are derived. Message props are `UmlMessageProps`.

| Type | Values |
|---|---|
| `UmlCommunicationElementType` | `uml.Lifeline` |
| `UmlCommunicationLineType` | `uml.Connector`, `uml.Message` |

## uml-use-case

`diagram: 'uml.use-case'`.

| Type | Values |
|---|---|
| `UmlUseCaseElementType` | `uml.Actor`, `uml.UseCase`, `uml.Subject`, `uml.Comment` |
| `UmlUseCaseMemberType` | `uml.ExtensionPoint` |
| `UmlUseCaseLineType` | `uml.Association`, `uml.Include`, `uml.Extend`, `uml.Generalization`, `uml.CommentLink` |
| `UmlExtendProps` | `extensionPoints` (ids, one at least), `condition`, `stereotypes` |

## uml-activity

`diagram: 'uml.activity'`. A node's `parent` is its partition, drawn as a lane.

| Type | Values |
|---|---|
| `UmlActivityElementType` | `uml.InitialNode`, `uml.ActivityFinalNode`, `uml.FlowFinalNode`, `uml.Action`, `uml.CallBehaviorAction`, `uml.SendSignalAction`, `uml.AcceptEventAction`, `uml.DecisionNode`, `uml.MergeNode`, `uml.ForkNode`, `uml.JoinNode`, `uml.ObjectNode`, `uml.DataStoreNode`, `uml.ActivityPartition`, `uml.Comment` |
| `UmlActivityLineType` | `uml.ControlFlow`, `uml.ObjectFlow`, `uml.CommentLink` |
| `UmlFlowProps` | `guard` (drawn `name [guard]`), `stereotypes` |

## uml-state-machine

`diagram: 'uml.state-machine'`.

| Type | Values |
|---|---|
| `UmlStateMachineElementType` | `uml.State`, `uml.Pseudostate`, `uml.FinalState`, `uml.Comment` |
| `UmlStateMachineMemberType` | `uml.Region`, `uml.InternalTransition` |
| `UmlStateMachineLineType` | `uml.Transition`, `uml.CommentLink` |
| `UmlStateProps` | `entry`, `do`, `exit`, `stereotypes` |
| `UmlPseudostateKind` | `initial`, `choice`, `junction`, `fork`, `join`, `shallowHistory`, `deepHistory`, `terminate` |
| `UmlPseudostateProps` | `kind`, `stereotypes` |
| `UmlTransitionProps` | `trigger`, `guard`, `effect` (drawn `trigger [guard] / effect`), `stereotypes` |

## uml-interaction-overview

`diagram: 'uml.interaction-overview'`. Flows take `UmlFlowProps`; an interaction use's or inline interaction's `opensView` names a `uml.sequence` view.

| Type | Values |
|---|---|
| `UmlInteractionOverviewElementType` | `uml.InitialNode`, `uml.ActivityFinalNode`, `uml.FlowFinalNode`, `uml.DecisionNode`, `uml.MergeNode`, `uml.ForkNode`, `uml.JoinNode`, `uml.InteractionUse`, `uml.Interaction`, `uml.Comment` |
| `UmlInteractionOverviewLineType` | `uml.ControlFlow`, `uml.CommentLink` |

## uml-component

`diagram: 'uml.component'`.

| Type | Values |
|---|---|
| `UmlComponentElementType` | `uml.Component`, `uml.Interface`, `uml.Artifact`, `uml.Package`, `uml.Comment` |
| `UmlComponentMemberType` | `uml.Port` |
| `UmlComponentLineType` | `uml.InterfaceRealization`, `uml.ComponentRealization`, `uml.Usage`, `uml.Connector`, `uml.Dependency`, `uml.Manifestation`, `uml.CommentLink` |
| `UmlPortProps` | `valueType` (drawn `name : Type`), `stereotypes` |
| `UmlConnectorProps` | `kind` (`assembly`, the default, or `delegation`); in a composite structure view, `ends.from.part` or `ends.to.part`; `stereotypes` |
| `UmlStructurePresent` | `as: 'ball'` (an interface as a ball), a port's `side`, and on a part each of its type's `ports`' sides |

## uml-deployment

`diagram: 'uml.deployment'`.

| Type | Values |
|---|---|
| `UmlDeploymentElementType` | `uml.Node`, `uml.Device`, `uml.ExecutionEnvironment`, `uml.Artifact`, `uml.DeploymentSpecification`, `uml.Component`, `uml.Comment` |
| `UmlDeploymentLineType` | `uml.Deployment`, `uml.Manifestation`, `uml.CommunicationPath`, `uml.Dependency`, `uml.CommentLink` |

## uml-composite-structure

`diagram: 'uml.composite-structure'`. The view's `subject` is drawn as a box holding its parts and collaboration uses.

| Type | Values |
|---|---|
| `UmlCompositeStructureElementType` | `uml.Class`, `uml.Component`, `uml.Collaboration`, `uml.CollaborationUse`, `uml.Comment` |
| `UmlCompositeStructureMemberType` | `uml.Property` (a part or role), `uml.Port` |
| `UmlCompositeStructureLineType` | `uml.Connector`, `uml.RoleBinding`, `uml.CommentLink` |
| `UmlPartProps` | `valueType`, `multiplicity`, `aggregation` (`composite`, `shared`: drawn dashed), `stereotypes` |
| `UmlCollaborationUseProps` | `collaboration`, `stereotypes` |

## uml-profile

`diagram: 'uml.profile'`.

| Type | Values |
|---|---|
| `UmlProfileElementType` | `uml.Profile`, `uml.Stereotype`, `uml.MetaclassReference`, `uml.Enumeration`, `uml.Package`, `uml.Comment` |
| `UmlProfileMemberType` | `uml.Property` (a tag definition), `uml.EnumerationLiteral` |
| `UmlProfileLineType` | `uml.Extension`, `uml.ProfileApplication`, `uml.Generalization`, `uml.CommentLink` |
| `UmlStereotypeProps` | `isAbstract` |
| `UmlExtensionProps` | `isRequired` |

## uml-timing

`diagram: 'uml.timing'`. Lifelines are listed top to bottom in `nodeIds`; messages are inline in the view's `edges`; changes and constraints are in its `timeline`.

| Type | Values |
|---|---|
| `UmlTimingElementType` | `uml.Lifeline` |
| `UmlTimingLineType` | `uml.Message` |
| `UmlTimingLifelineProps` | `represents`, `states` (top to bottom), `stereotypes` |
| `UmlTimingMessageProps` | `sort` (`call`, `async`, `reply`), `replyTo`, `sentAt`, `receivedAt`, `stereotypes` |
| `UmlTimeline` | `unit`, `changes`, `constraints` |
| `UmlTimingChange` | `{ id, lifeline, at, state }` |
| `UmlTimingConstraint` | `{ id, type, from, to, label }`, `type` `uml.DurationConstraint` or `uml.TimeConstraint` |
| `UmlTimingPresent` | `as: 'values'`: a value lifeline |

## uml-information-flow

`diagram: 'uml.information-flow'`.

| Type | Values |
|---|---|
| `UmlInformationFlowElementType` | `uml.Class`, `uml.Interface`, `uml.Component`, `uml.Actor`, `uml.InformationItem`, `uml.Comment` |
| `UmlInformationFlowLineType` | `uml.InformationFlow`, `uml.CommentLink` |
| `UmlInformationFlowProps` | `conveyed` (ids of items or classifiers) |

## er

`diagram: 'er'`. `notation`: `crowsfoot` (default) or `idef1x`.

| Type | Values |
|---|---|
| `ErElementType` | `er.Entity`, `uml.Comment` |
| `ErMemberType` | `er.Column` |
| `ErLineType` | `er.Relationship` (from the referenced entity to the referring one), `uml.CommentLink` |
| `ErColumnProps` | `dataType`, `primaryKey`, `foreignKey`, `references` (a column id), `nullable`, `unique` |
| `ErRelationshipProps` | `identifying`, `ends.from.multiplicity`, `ends.to.multiplicity` |

## flowchart

`diagram: 'flowchart'`. Laid out down by default.

| Type | Values |
|---|---|
| `FlowchartElementType` | `flow.Terminator`, `flow.Process`, `flow.Decision`, `flow.InputOutput`, `flow.PredefinedProcess`, `flow.Document`, `flow.Database`, `flow.ManualInput`, `flow.Delay`, `flow.Connector`, `uml.Comment` |
| `FlowchartLineType` | `flow.Flow`, `uml.CommentLink` |

## dfd

`diagram: 'dfd'`. `notation`: `yourdon` (default) or `gane-sarson`. A process's `opensView` names its level.

| Type | Values |
|---|---|
| `DfdElementType` | `dfd.Process`, `dfd.DataStore`, `dfd.ExternalEntity`, `uml.Comment` |
| `DfdLineType` | `dfd.DataFlow`, `uml.CommentLink` |
| `DfdNumberProps` | `number` (`1`, `1.2`, `D1`) |

## c4

`diagram` one of the six `C4ViewType` values.

| Type | Values |
|---|---|
| `C4ViewType` | `c4.landscape`, `c4.context`, `c4.container`, `c4.component`, `c4.dynamic`, `c4.deployment` |
| `C4ElementType` | `c4.Person`, `c4.SoftwareSystem`, `c4.Container`, `c4.Component`, `c4.DeploymentNode`, `c4.ContainerInstance`, `uml.Comment` |
| `C4LineType` | `c4.Relationship` (its `label` the description), `uml.CommentLink` |
| `C4ElementProps` | `description`, `technology`, `external`, `shape` (a card [`Shape`](../api/model-and-schema.md#shape) other than `node`, which is the deployment view's: `box`, `person`, `robot`, `browser`, `window`, `terminal`, `mobile`, `cylinder`, `pipe`, `folder`, `document` or `hexagon`; any other name draws the default, `person` for a person and `box` for the rest), `container` (an instance's container) |
| `C4RelationshipProps` | `technology` |

## sysml-requirement sysml-block-definition sysml-internal-block sysml-parametric

`diagram` one of the four `SysmlViewType` values.

| Type | Values |
|---|---|
| `SysmlViewType` | `sysml.requirement`, `sysml.block-definition`, `sysml.internal-block`, `sysml.parametric` |
| `SysmlElementType` | `sysml.Requirement`, `sysml.TestCase`, `sysml.Block`, `sysml.InterfaceBlock`, `sysml.ConstraintBlock`, `sysml.ValueType`, `uml.Package`, `uml.Comment` |
| `SysmlMemberType` | `sysml.PartProperty`, `sysml.ReferenceProperty`, `sysml.ValueProperty`, `sysml.ConstraintProperty`, `sysml.Port`, `sysml.FlowProperty`, `sysml.ConstraintParameter`, `uml.Operation` |
| `SysmlLineType` | `sysml.DeriveReqt`, `sysml.Satisfy`, `sysml.Verify`, `sysml.Refine`, `sysml.Trace`, `sysml.Copy`, `sysml.Connector`, `sysml.BindingConnector`, `uml.Association`, `uml.Generalization`, `uml.Dependency`, `uml.CommentLink` |
| `SysmlRequirementProps` | `reqId`, `text`, `risk` (`low`, `medium`, `high`), `verifyMethod`, `stereotypes` |
| `SysmlClassifierProps` | `constraint` (a constraint block's), `unit`, `quantityKind` (a value type's) |
| `SysmlPortProps` | `kind` (`proxy`, `full`), `valueType` (`~` before it conjugates) |
| `SysmlFlowPropertyProps` | `direction` (`in`, `out`, `inout`), `valueType` |
| `SysmlConnectorProps` | `ends.from.part`, `ends.to.part`, `itemFlow` |
| `SysmlItemFlow` | `{ item, direction }`, `direction` `from-to` or `to-from` |

## mindmap

`diagram: 'mindmap'`. Topics only, the tree by `parent`; a first-level topic's half in `present.<id>.side`.

| Type | Values |
|---|---|
| `MindmapElementType` | `mindmap.Topic` |

## gcp azure aws

`diagram: 'gcp'`, `'azure'` or `'aws'`. Groups own what they hold by `parent`. A service's icon is drawn from the model's `icons` table at `<pack>/<props.icon>`, else as a glyph with its full name; the module never fetches an icon.

| Type | Values |
|---|---|
| `GcpElementType` | `gcp.Zone`, `gcp.Product`, `gcp.User` |
| `GcpLineType` | `gcp.Path` |
| `AzureElementType` | `azure.Group`, `azure.Service` |
| `AzureLineType` | `azure.Connector` |
| `AwsElementType` | `aws.Group`, `aws.Service`, `aws.Resource` |
| `AwsLineType` | `aws.Connection` |
| `CloudElementProps` | `zoneType` (on `gcp.Zone`), `groupType` (on `azure.Group` and `aws.Group`), `icon` (the pinned pack's own id, such as `Cloud-Run`) |

## bpmn

`diagram: 'bpmn'`. A pool owns its lanes as members; a flow node's `parent` is its innermost lane, its pool, its sub-process or none.

| Type | Values |
|---|---|
| `BpmnElementType` | `bpmn.Participant`, `bpmn.Task`, `bpmn.SubProcess`, `bpmn.CallActivity`, `bpmn.StartEvent`, `bpmn.EndEvent`, `bpmn.IntermediateCatchEvent`, `bpmn.IntermediateThrowEvent`, `bpmn.BoundaryEvent`, `bpmn.ExclusiveGateway`, `bpmn.ParallelGateway`, `bpmn.DataObject`, `bpmn.DataStoreReference`, `bpmn.TextAnnotation`, `bpmn.Group` |
| `BpmnMemberType` | `bpmn.Lane` |
| `BpmnLineType` | `bpmn.SequenceFlow`, `bpmn.MessageFlow`, `bpmn.Association`, `bpmn.DataAssociation` |
| `BpmnElementProps` | `documentation`, `processRef`, `taskType` (`none`, `user`, `service`), `definition` (`none`, `message`, `timer`, `terminate`), `attachedTo`, `cancelActivity`, `calledElement`, `dataStoreRef`, `categoryValueRef`, `default` (an exclusive gateway's or an activity's default flow: the id of one of its sequence flows out) |
| `BpmnLineProps` | `documentation`, `direction` (`none`, `one`, `both`: an association's arrowheads) |

<!-- PACK_TYPES_START -->

## ea-archimate

`diagram: 'ea.archimate'`.

| Type | Values |
|---|---|
| `EaArchimateElementType` | `ea.Stakeholder`, `ea.Driver`, `ea.Goal`, `ea.Requirement`, `ea.Constraint`, `ea.Capability`, `ea.ValueStream`, `ea.CourseOfAction`, `ea.Resource`, `ea.BusinessActor`, `ea.BusinessRole`, `ea.BusinessProcess`, `ea.BusinessService`, `ea.BusinessObject`, `ea.ApplicationComponent`, `ea.ApplicationService`, `ea.ApplicationInterface`, `ea.DataObject`, `ea.Node`, `ea.Device`, `ea.SystemSoftware`, `ea.TechnologyService`, `ea.Artifact`, `ea.Equipment`, `ea.Facility`, `ea.Grouping`, `ea.Location` |
| `EaArchimateLineType` | `ea.Serving`, `ea.Realization`, `ea.Assignment`, `ea.Composition`, `ea.Aggregation`, `ea.Access`, `ea.Flow`, `ea.Triggering`, `ea.Influence`, `ea.Association` |
| `ea.Stakeholder` | `stereotype`, `description` |
| `ea.Driver` | `stereotype`, `description` |
| `ea.Goal` | `stereotype`, `description` |
| `ea.Requirement` | `stereotype`, `description` |
| `ea.Constraint` | `stereotype`, `description` |
| `ea.Capability` | `stereotype`, `description` |
| `ea.ValueStream` | `stereotype`, `description` |
| `ea.CourseOfAction` | `stereotype`, `description` |
| `ea.Resource` | `stereotype`, `description` |
| `ea.BusinessActor` | `stereotype`, `description` |
| `ea.BusinessRole` | `stereotype`, `description` |
| `ea.BusinessProcess` | `stereotype`, `description` |
| `ea.BusinessService` | `stereotype`, `description` |
| `ea.BusinessObject` | `stereotype`, `description` |
| `ea.ApplicationComponent` | `stereotype`, `description` |
| `ea.ApplicationService` | `stereotype`, `description` |
| `ea.ApplicationInterface` | `stereotype`, `description` |
| `ea.DataObject` | `stereotype`, `description` |
| `ea.Node` | `stereotype`, `description` |
| `ea.Device` | `stereotype`, `description` |
| `ea.SystemSoftware` | `stereotype`, `description` |
| `ea.TechnologyService` | `stereotype`, `description` |
| `ea.Artifact` | `stereotype`, `description` |
| `ea.Equipment` | `stereotype`, `description` |
| `ea.Facility` | `stereotype`, `description` |
| `ea.Grouping` | `stereotype`, `description` |
| `ea.Location` | `stereotype`, `description` |

## ea-capability-map

`diagram: 'ea.capability-map'`.

| Type | Values |
|---|---|
| `EaCapabilityMapElementType` | `ea.CapabilityGroup`, `ea.Capability` |
| `EaCapabilityMapLineType` | `ea.Dependency` |
| `ea.CapabilityGroup` | `owner` |
| `ea.Capability` | `level`, `maturity`, `heat`, `status`, `owner` |

## ea-it-state

`diagram: 'ea.it-state'`.

| Type | Values |
|---|---|
| `EaItStateElementType` | `ea.Domain`, `ea.Application`, `ea.Platform`, `ea.Database`, `ea.Integration`, `ea.ExternalSystem`, `ea.LegacySystem` |
| `EaItStateLineType` | `ea.IntegrationFlow`, `ea.DataFeed` |
| `ea.Domain` | `owner` |
| `ea.Application` | `lifecycle`, `tech`, `owner` |
| `ea.Platform` | `lifecycle`, `tech` |
| `ea.Database` | `lifecycle`, `tech` |
| `ea.Integration` | `tech` |
| `ea.ExternalSystem` | `owner` |
| `ea.LegacySystem` | `lifecycle`, `owner` |
| `ea.IntegrationFlow` | `protocol` |
| `ea.DataFeed` | `protocol` |

## ea-arch-delta

`diagram: 'ea.arch-delta'`.

| Type | Values |
|---|---|
| `EaArchDeltaElementType` | `ea.Zone`, `ea.SystemNode`, `ea.ServiceNode`, `ea.DataNode` |
| `EaArchDeltaLineType` | `ea.DeltaFlow` |
| `ea.Zone` | `state` |
| `ea.SystemNode` | `state`, `phase`, `target` |
| `ea.ServiceNode` | `state`, `phase`, `target` |
| `ea.DataNode` | `state`, `phase` |
| `ea.DeltaFlow` | `state` |

## ea-control-stack

`diagram: 'ea.control-stack'`.

| Type | Values |
|---|---|
| `EaControlStackElementType` | `ea.ControlLayer`, `ea.Control`, `ea.Policy` |
| `EaControlStackLineType` | `ea.Enforces`, `ea.Mitigates` |
| `ea.ControlLayer` | `order`, `domain` |
| `ea.Control` | `controlId`, `framework`, `coverage`, `automated` |
| `ea.Policy` | `framework`, `coverage` |

## ea-rbac-matrix

`diagram: 'ea.rbac-matrix'`.

| Type | Values |
|---|---|
| `EaRbacMatrixElementType` | `ea.Subject`, `ea.Resource` |
| `EaRbacMatrixLineType` | `ea.Permission` |
| `ea.Subject` | `scope` |
| `ea.Resource` | `classification` |
| `ea.Permission` | `effect`, `actions` |

## sec-threat-model

`diagram: 'sec.threat-model'`.

| Type | Values |
|---|---|
| `SecThreatModelElementType` | `sec.TrustBoundary`, `sec.Actor`, `sec.Process`, `sec.DataStore`, `sec.Asset`, `sec.Threat`, `sec.Mitigation` |
| `SecThreatModelLineType` | `sec.DataFlow`, `sec.AttackPath`, `sec.Mitigates` |
| `sec.TrustBoundary` | `zone` |
| `sec.Threat` | `stride`, `severity`, `mitigated` |
| `sec.DataFlow` | `protocol`, `encrypted`, `authenticated` |

## infra-k8s

`diagram: 'infra.k8s'`.

| Type | Values |
|---|---|
| `InfraK8sElementType` | `k8s.Cluster`, `k8s.Namespace`, `k8s.Ingress`, `k8s.Service`, `k8s.Deployment`, `k8s.StatefulSet`, `k8s.Pod`, `k8s.HPA`, `k8s.PVC`, `k8s.ConfigMap`, `k8s.Secret` |
| `InfraK8sLineType` | `k8s.RoutesTo`, `k8s.Selects`, `k8s.Mounts`, `k8s.Scales`, `k8s.Reads` |
| `k8s.Service` | `serviceType` |
| `k8s.Deployment` | `replicas`, `image` |
| `k8s.HPA` | `minReplicas`, `maxReplicas` |
| `k8s.PVC` | `size` |
| `k8s.RoutesTo` | `port` |

## infra-network

`diagram: 'infra.network'`.

| Type | Values |
|---|---|
| `InfraNetworkElementType` | `net.Region`, `net.VPC`, `net.Subnet`, `net.Gateway`, `net.Firewall`, `net.LoadBalancer`, `net.Router`, `net.Endpoint` |
| `InfraNetworkLineType` | `net.Route`, `net.Peering`, `net.Tunnel`, `net.Allows`, `net.Blocks` |
| `net.VPC` | `cidr` |
| `net.Subnet` | `cidr`, `tier`, `az` |
| `net.Firewall` | `rules` |
| `net.Route` | `cidr` |

## infra-rack

`diagram: 'infra.rack'`.

| Type | Values |
|---|---|
| `InfraRackElementType` | `rack.Cabinet`, `rack.Device` |
| `InfraRackLineType` | `rack.Link` |
| `rack.Cabinet` | `totalU`, `location` |
| `rack.Device` | `deviceType`, `uStart`, `uHeight`, `powerW` |
| `rack.Link` | `speed`, `media` |

## data-medallion

`diagram: 'data.medallion'`.

| Type | Values |
|---|---|
| `DataMedallionElementType` | `data.Zone`, `data.Source`, `data.BronzeTable`, `data.SilverTable`, `data.GoldTable`, `data.QualityPolicy` |
| `DataMedallionLineType` | `data.Ingests`, `data.Transforms`, `data.EnforcesQuality`, `data.Publishes` |
| `data.Zone` | `tier` |
| `data.BronzeTable` | `format`, `owner` |
| `data.SilverTable` | `format`, `sla` |
| `data.GoldTable` | `format`, `sla` |
| `data.QualityPolicy` | `rules`, `onFail` |

## data-dp-integration

`diagram: 'data.dp-integration'`.

| Type | Values |
|---|---|
| `DataDpIntegrationElementType` | `data.SourceSystem`, `data.IngestionPipeline`, `data.DataProduct`, `data.Catalog`, `data.Consumer` |
| `DataDpIntegrationLineType` | `data.Stream`, `data.Batch`, `data.API`, `data.Contract` |
| `data.DataProduct` | `domain`, `sla`, `owner`, `contract` |
| `data.SourceSystem` | `owner` |
| `data.Consumer` | `owner` |

## data-db-schema

`diagram: 'data.db-schema'`.

| Type | Values |
|---|---|
| `DataDbSchemaElementType` | `data.Schema`, `data.Table`, `data.View`, `data.MaterializedView` |
| `DataDbSchemaLineType` | `data.ForeignKey`, `data.ViewSource` |
| `data.Column` | `dataType`, `primaryKey`, `foreignKey`, `references`, `unique`, `nullable` |
| `data.Index` | `method`, `unique` |
| `data.Constraint` | `kind`, `expression` |
| `data.ForeignKey` | `fromColumn`, `toColumn`, `onDelete` |

## data-event-modeling

`diagram: 'data.event-modeling'`.

| Type | Values |
|---|---|
| `DataEventModelingElementType` | `em.UIView`, `em.Trigger`, `em.Command`, `em.Processor`, `em.Automation`, `em.Event`, `em.ReadModel`, `em.Swimlane` |
| `DataEventModelingLineType` | `em.Triggers`, `em.Produces`, `em.Projects`, `em.Reads`, `em.Reacts` |
| `em.Command` | `step`, `slice` |
| `em.Event` | `step`, `slice` |
| `em.ReadModel` | `step`, `slice` |
| `em.UIView` | `step`, `actor` |

## data-event-storming

`diagram: 'data.event-storming'`.

| Type | Values |
|---|---|
| `DataEventStormingElementType` | `es.BoundedContext`, `es.DomainEvent`, `es.Command`, `es.Aggregate`, `es.Actor`, `es.Policy`, `es.ReadModel`, `es.ExternalSystem`, `es.Hotspot` |
| `DataEventStormingLineType` | `es.Flow` |
| `es.DomainEvent` | `notes` |
| `es.Command` | `notes` |
| `es.Aggregate` | `notes` |
| `es.Actor` | `notes` |
| `es.Policy` | `notes` |
| `es.ReadModel` | `notes` |
| `es.ExternalSystem` | `notes` |
| `es.Hotspot` | `notes` |

## chart-sankey

`diagram: 'chart.sankey'`.

| Type | Values |
|---|---|
| `ChartSankeyElementType` | `chart.Stage` |
| `ChartSankeyLineType` | `chart.Flow` |
| `chart.Stage` | `column`, `value` |
| `chart.Flow` | `value` |

## chart-bar

`diagram: 'chart.bar'`.

| Type | Values |
|---|---|
| `ChartBarElementType` | `chart.Bar`, `chart.BarGroup` |
| `ChartBarLineType` | none |
| `chart.Bar` | `value`, `series`, `category` |

## chart-line

`diagram: 'chart.line'`.

| Type | Values |
|---|---|
| `ChartLineElementType` | `chart.Point`, `chart.Series` |
| `ChartLineLineType` | none |
| `chart.Point` | `series`, `x`, `y` |

## chart-scatter

`diagram: 'chart.scatter'`.

| Type | Values |
|---|---|
| `ChartScatterElementType` | `chart.Point`, `chart.Bubble` |
| `ChartScatterLineType` | none |
| `chart.Bubble` | `x`, `y`, `size`, `category` |

## chart-heatmap

`diagram: 'chart.heatmap'`.

| Type | Values |
|---|---|
| `ChartHeatmapElementType` | `chart.Cell` |
| `ChartHeatmapLineType` | none |
| `chart.Cell` | `row`, `col`, `value` |

## chart-treemap

`diagram: 'chart.treemap'`.

| Type | Values |
|---|---|
| `ChartTreemapElementType` | `chart.Group`, `chart.Tile` |
| `ChartTreemapLineType` | none |
| `chart.Tile` | `value` |

## chart-waterfall

`diagram: 'chart.waterfall'`.

| Type | Values |
|---|---|
| `ChartWaterfallElementType` | `chart.Step` |
| `ChartWaterfallLineType` | none |
| `chart.Step` | `kind`, `value` |

## chart-unit-grid

`diagram: 'chart.unit-grid'`.

| Type | Values |
|---|---|
| `ChartUnitGridElementType` | `chart.Segment` |
| `ChartUnitGridLineType` | none |
| `chart.Segment` | `value`, `category` |

## ops-swimlane

`diagram: 'ops.swimlane'`.

| Type | Values |
|---|---|
| `OpsSwimlaneElementType` | `ops.Lane`, `ops.Start`, `ops.Step`, `ops.Decision`, `ops.HandoffGate`, `ops.End` |
| `OpsSwimlaneLineType` | `ops.Handoff`, `ops.Escalation` |
| `ops.Lane` | `order`, `role` |
| `ops.Step` | `lane`, `sla`, `duration` |
| `ops.Handoff` | `sla`, `artifact` |

## ops-service-blueprint

`diagram: 'ops.service-blueprint'`.

| Type | Values |
|---|---|
| `OpsServiceBlueprintElementType` | `ops.Evidence`, `ops.CustomerAction`, `ops.FrontstageAction`, `ops.BackstageAction`, `ops.SupportProcess` |
| `OpsServiceBlueprintLineType` | `ops.Interaction`, `ops.SupportFlow`, `ops.FailPoint` |
| `ops.FrontstageAction` | `touchpoint`, `failPoint` |
| `ops.BackstageAction` | `system`, `failPoint` |

## ops-gantt

`diagram: 'ops.gantt'`.

| Type | Values |
|---|---|
| `OpsGanttElementType` | `ops.Phase`, `ops.Task`, `ops.Milestone` |
| `OpsGanttLineType` | `ops.Dependency` |
| `ops.Task` | `start`, `duration`, `progress`, `assignee` |
| `ops.Milestone` | `start` |
| `ops.Dependency` | `kind`, `lag` |

## ops-schedule-network

`diagram: 'ops.schedule-network'`.

| Type | Values |
|---|---|
| `OpsScheduleNetworkElementType` | `ops.StartMilestone`, `ops.Activity`, `ops.EndMilestone` |
| `OpsScheduleNetworkLineType` | `ops.Precedence` |
| `ops.Activity` | `duration`, `optimistic`, `mostLikely`, `pessimistic` |
| `ops.Precedence` | `lag` |

## ops-kanban

`diagram: 'ops.kanban'`.

| Type | Values |
|---|---|
| `OpsKanbanElementType` | `ops.Column`, `ops.Card` |
| `OpsKanbanLineType` | `ops.BlockedBy`, `ops.Related` |
| `ops.Column` | `order`, `wipLimit` |
| `ops.Card` | `priority`, `blocked`, `blockedReason`, `assignee`, `points` |

## ops-procedure

`diagram: 'ops.procedure'`.

| Type | Values |
|---|---|
| `OpsProcedureElementType` | `ops.Stage`, `ops.Step`, `ops.Gate`, `ops.Checkpoint` |
| `OpsProcedureLineType` | `ops.Next`, `ops.Branch`, `ops.Rollback` |
| `ops.Stage` | `order`, `gate` |
| `ops.Step` | `stepNumber`, `owner`, `duration`, `automated`, `rollback` |
| `ops.Gate` | `owner` |

## strat-wardley

`diagram: 'strat.wardley'`.

| Type | Values |
|---|---|
| `StratWardleyElementType` | `strat.UserNeed`, `strat.Component`, `strat.Anchor`, `uml.Comment` |
| `StratWardleyLineType` | `strat.Dependency`, `strat.Evolution`, `uml.CommentLink` |
| `strat.Component` | `evolution`, `visibility`, `inertia`, `evolveTo` |
| `strat.UserNeed` | `evolution`, `visibility` |

## strat-quadrant

`diagram: 'strat.quadrant'`.

| Type | Values |
|---|---|
| `StratQuadrantElementType` | `strat.Item`, `uml.Comment` |
| `StratQuadrantLineType` | `strat.Move`, `uml.CommentLink` |
| `strat.Item` | `x`, `y`, `size` |

## strat-radar

`diagram: 'strat.radar'`.

| Type | Values |
|---|---|
| `StratRadarElementType` | `strat.Axis`, `strat.Series`, `uml.Comment` |
| `StratRadarLineType` | `strat.Compare`, `uml.CommentLink` |
| `strat.Axis` | `max` |
| `strat.Series` | `tone` |

## strat-polar

`diagram: 'strat.polar'`.

| Type | Values |
|---|---|
| `StratPolarElementType` | `strat.Spoke`, `uml.Comment` |
| `StratPolarLineType` | `strat.Relation`, `uml.CommentLink` |
| `strat.Spoke` | `value`, `angle` |

## strat-journey

`diagram: 'strat.journey'`.

| Type | Values |
|---|---|
| `StratJourneyElementType` | `strat.Stage`, `strat.Step`, `strat.PainPoint`, `uml.Comment` |
| `StratJourneyLineType` | `strat.Flow`, `uml.CommentLink` |
| `strat.Step` | `score`, `painPoint`, `actor` |

## strat-story-map

`diagram: 'strat.story-map'`.

| Type | Values |
|---|---|
| `StratStoryMapElementType` | `strat.Activity`, `strat.Task`, `strat.Story`, `strat.Release`, `uml.Comment` |
| `StratStoryMapLineType` | `strat.Dependency`, `uml.CommentLink` |
| `strat.Story` | `release`, `points` |

## strat-causal-loop

`diagram: 'strat.causal-loop'`.

| Type | Values |
|---|---|
| `StratCausalLoopElementType` | `strat.Variable`, `strat.Stage`, `strat.Node`, `uml.Comment` |
| `StratCausalLoopLineType` | `strat.Reinforce`, `strat.Balance`, `uml.CommentLink` |
| `strat.Variable` | `tone`, `weight` |
| `strat.Reinforce` | `polarity`, `delay` |

## strat-venn

`diagram: 'strat.venn'`.

| Type | Values |
|---|---|
| `StratVennElementType` | `strat.Set`, `strat.Node`, `uml.Comment` |
| `StratVennLineType` | `strat.Intersection`, `strat.Relation`, `uml.CommentLink` |
| `strat.Set` | `tone`, `weight` |

## strat-pyramid

`diagram: 'strat.pyramid'`.

| Type | Values |
|---|---|
| `StratPyramidElementType` | `strat.Tier`, `strat.Node`, `uml.Comment` |
| `StratPyramidLineType` | `strat.Supports`, `strat.Dependency`, `uml.CommentLink` |
| `strat.Tier` | `level`, `pct`, `tone` |

## strat-funnel

`diagram: 'strat.funnel'`.

| Type | Values |
|---|---|
| `StratFunnelElementType` | `strat.Stage`, `strat.Tier`, `uml.Comment` |
| `StratFunnelLineType` | `strat.Flow`, `strat.Conversion`, `uml.CommentLink` |
| `strat.Stage` | `value`, `pct`, `tone` |

## strat-loop-venn-pyramid

`diagram: 'strat.loop-venn-pyramid'` *(backward-compatible alias dispatching by `view.mode`: `'loop'`, `'venn'`, `'pyramid'`, or `'funnel'`)*.

| Type | Values |
|---|---|
| `StratLoopVennPyramidElementType` | `strat.Node`, `strat.Stage`, `strat.Set`, `strat.Tier`, `uml.Comment` |
| `StratLoopVennPyramidLineType` | `strat.Reinforce`, `uml.CommentLink` |
| `strat.Node` | `tone`, `weight` |

## org-chart

`diagram: 'org.chart'`.

| Type | Values |
|---|---|
| `OrgChartElementType` | `org.Person`, `org.Role`, `org.Unit`, `uml.Comment` |
| `OrgChartLineType` | `org.ReportsTo`, `org.DottedLine`, `org.EscalatesTo`, `uml.CommentLink` |
| `org.Person` | `title`, `department`, `assistant` |
| `org.Role` | `title` |

## org-tree

`diagram: 'org.tree'`.

| Type | Values |
|---|---|
| `OrgTreeElementType` | `org.Node`, `uml.Comment` |
| `OrgTreeLineType` | `org.Branch`, `uml.CommentLink` |
| `org.Node` | `subtitle` |

## org-nested

`diagram: 'org.nested'`.

| Type | Values |
|---|---|
| `OrgNestedElementType` | `org.Scope`, `org.Member`, `uml.Comment` |
| `OrgNestedLineType` | `org.Link`, `uml.CommentLink` |
| `org.Scope` | `tone` |

## tech-git-graph

`diagram: 'tech.git-graph'`.

| Type | Values |
|---|---|
| `TechGitGraphElementType` | `tech.Commit`, `uml.Comment` |
| `TechGitGraphLineType` | `tech.Parent`, `tech.Merge`, `tech.Rebase`, `uml.CommentLink` |
| `tech.Commit` | `branch`, `tag`, `type` |

## tech-dependency

`diagram: 'tech.dependency'`.

| Type | Values |
|---|---|
| `TechDependencyElementType` | `tech.Module`, `tech.Package`, `uml.Comment` |
| `TechDependencyLineType` | `tech.Imports`, `uml.CommentLink` |
| `tech.Module` | `layer` |

## tech-packet

`diagram: 'tech.packet'`.

| Type | Values |
|---|---|
| `TechPacketElementType` | `tech.Field`, `uml.Comment` |
| `TechPacketLineType` | `tech.FieldRef`, `uml.CommentLink` |
| `tech.Field` | `bits`, `offset` |

## tech-wavedrom

`diagram: 'tech.wavedrom'`.

| Type | Values |
|---|---|
| `TechWavedromElementType` | `tech.Signal`, `uml.Comment` |
| `TechWavedromLineType` | `tech.Trigger`, `uml.CommentLink` |
| `tech.Signal` | `wave` |

## tech-wireviz

`diagram: 'tech.wireviz'`.

| Type | Values |
|---|---|
| `TechWirevizElementType` | `tech.Connector`, `tech.Cable`, `uml.Comment` |
| `TechWirevizLineType` | `tech.Wire`, `uml.CommentLink` |
| `tech.Connector` | `pinCount`, `gender` |
| `tech.Cable` | `wireCount`, `gauge` |

## sci-sbgn

`diagram: 'sci.sbgn'`.

| Type | Values |
|---|---|
| `SciSbgnElementType` | `sci.Macromolecule`, `sci.SimpleChemical`, `sci.Process`, `sci.Complex`, `sci.Compartment`, `sci.NucleicAcidFeature`, `sci.Phenotype`, `uml.Comment` |
| `SciSbgnLineType` | `sci.Consumption`, `sci.Production`, `sci.Catalysis`, `sci.Inhibition`, `sci.Modulation`, `sci.Stimulation`, `uml.CommentLink` |
| `sci.Compartment` | `notation` |

## sci-axonometric

`diagram: 'sci.axonometric'`.

| Type | Values |
|---|---|
| `SciAxonometricElementType` | `sci.Layer`, `sci.Block`, `uml.Comment` |
| `SciAxonometricLineType` | `sci.VerticalLink`, `uml.CommentLink` |
| `sci.Layer` | `tier`, `ix`, `iy` |
| `sci.Block` | `tier`, `ix`, `iy` |

## sci-exploded

`diagram: 'sci.exploded'`.

| Type | Values |
|---|---|
| `SciExplodedElementType` | `sci.Assembly`, `sci.Part`, `uml.Comment` |
| `SciExplodedLineType` | `sci.ExplodeAxis`, `sci.Fastener`, `uml.CommentLink` |
| `sci.Part` | `offset` |

## ed-timeline

`diagram: 'ed.timeline'`.

| Type | Values |
|---|---|
| `EdTimelineElementType` | `ed.Milestone`, `ed.Era`, `uml.Comment` |
| `EdTimelineLineType` | `ed.Follows`, `uml.CommentLink` |
| `ed.Milestone` | `date` |

## ed-fishbone

`diagram: 'ed.fishbone'`.

| Type | Values |
|---|---|
| `EdFishboneElementType` | `ed.Effect`, `ed.Category`, `ed.Cause`, `uml.Comment` |
| `EdFishboneLineType` | `ed.Causes`, `uml.CommentLink` |
| `ed.Cause` | `category` |

## ed-freeform

`diagram: 'ed.freeform'`.

| Type | Values |
|---|---|
| `EdFreeformElementType` | `ed.Sticky`, `ed.Card`, `ed.Frame`, `uml.Comment` |
| `EdFreeformLineType` | `ed.Connector`, `uml.CommentLink` |
| `ed.Sticky` | `x`, `y`, `tone` |

## sysml-v2

`diagram: 'sysml.v2'`.

| Type | Values |
|---|---|
| `SysmlV2ElementType` | `sysml2.PartDef`, `sysml2.PartUsage`, `sysml2.RequirementDef`, `sysml2.RequirementUsage`, `sysml2.ActionDef`, `sysml2.PortDef`, `sysml2.ConstraintDef`, `sysml2.VerificationCase`, `sysml2.Package`, `uml.Comment` |
| `SysmlV2LineType` | `sysml2.Satisfy`, `sysml2.Verify`, `sysml2.Specialize`, `sysml2.Redefine`, `sysml2.Connect`, `uml.CommentLink` |
| `sysml2.RequirementDef` | `reqId`, `kerml` |
| `sysml2.PartDef` | `kerml` |
